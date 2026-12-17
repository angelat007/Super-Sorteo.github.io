// Historial de sorteos
// Guarda un registro de cada sorteo (fecha, lista de participantes, ganadores, suplentes y reemplazos con su motivo)
// SOLO en este navegador (IndexedDB), para poder demostrar cómo se hizo si alguien reclama.

class SorteoHistorial {
    constructor() {
        this.dbName = 'rifaito-historial';
        this.max = 30;              // máximo de sorteos guardados (se borran los más antiguos)
        this.dbPromise = null;
        this.actual = null;         // sorteo abierto en el detalle: { registro, lista, listaNorm }
        this.buscarTimer = null;

        this.modal = document.getElementById('historialModal');
        this.titulo = document.getElementById('historialTitulo');
        this.contenido = document.getElementById('historialContenido');

        this.iniciarInterfaz();
    }

    // ===== Base de datos =====

    abrirDB() {
        if (!this.dbPromise) {
            this.dbPromise = new Promise((resolve, reject) => {
                if (!window.indexedDB) {
                    reject(new Error('IndexedDB no disponible'));
                    return;
                }

                const request = window.indexedDB.open(this.dbName, 1);

                request.onupgradeneeded = () => {
                    const db = request.result;
                    db.createObjectStore('sorteos', { keyPath: 'id' });   // resumen de cada sorteo
                    db.createObjectStore('listas', { keyPath: 'id' });    // lista completa de participantes
                };
                request.onsuccess = () => resolve(request.result);
                request.onerror = () => reject(request.error);
            });

            // Si falla, se permite reintentar más adelante
            this.dbPromise.catch(() => { this.dbPromise = null; });
        }
        return this.dbPromise;
    }

    // Ejecuta un trabajo dentro de una transacción y devuelve su resultado al terminar
    async transaccion(almacenes, modo, trabajo) {
        const db = await this.abrirDB();

        return new Promise((resolve, reject) => {
            const tx = db.transaction(almacenes, modo);
            const objetos = almacenes.map(nombre => tx.objectStore(nombre));
            const resultado = trabajo(...objetos);

            tx.oncomplete = () => {
                resolve(resultado && typeof resultado === 'object' && 'result' in resultado ? resultado.result : resultado);
            };
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error || new Error('Transacción cancelada'));
        });
    }

    // Guarda (o actualiza) el registro de un sorteo. La lista de participantes se guarda solo la primera vez.
    async guardar(registro, lista = null) {
        try {
            const almacenes = lista ? ['sorteos', 'listas'] : ['sorteos'];

            await this.transaccion(almacenes, 'readwrite', (sorteos, listas) => {
                sorteos.put(registro);
                if (lista && listas) listas.put({ id: registro.id, lista });
            });

            await this.limitar();
            return true;
        } catch (error) {
            console.warn('No se pudo guardar el historial:', error);
            return false;
        }
    }

    // Todos los sorteos guardados, del más reciente al más antiguo
    async listar() {
        const registros = await this.transaccion(['sorteos'], 'readonly', (sorteos) => sorteos.getAll());
        return (registros || []).sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0));
    }

    async obtener(id) {
        return this.transaccion(['sorteos'], 'readonly', (sorteos) => sorteos.get(id));
    }

    async obtenerLista(id) {
        const fila = await this.transaccion(['listas'], 'readonly', (listas) => listas.get(id));
        return fila ? fila.lista : [];
    }

    async eliminar(id) {
        await this.transaccion(['sorteos', 'listas'], 'readwrite', (sorteos, listas) => {
            sorteos.delete(id);
            listas.delete(id);
        });
    }

    async vaciar() {
        await this.transaccion(['sorteos', 'listas'], 'readwrite', (sorteos, listas) => {
            sorteos.clear();
            listas.clear();
        });
    }

    // Borra los sorteos más antiguos si se pasa del máximo
    async limitar() {
        const todos = await this.listar();
        for (const sobrante of todos.slice(this.max)) {
            await this.eliminar(sobrante.id);
        }
    }

    // ===== Utilidades =====

    formatearFecha(iso) {
        if (!iso) return '';
        try {
            return new Date(iso).toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'medium' });
        } catch (error) {
            return iso;
        }
    }

    nombreAnimacion(tipo) {
        return { giratorio: 'Nombres giratorios', regresiva: 'Cuenta regresiva', ruleta: 'Ruleta' }[tipo] || tipo || '';
    }

    // Quita tildes y mayúsculas para buscar
    normalizar(texto) {
        return String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    }

    // "codigo<TAB>nombre" -> { nombre, codigo }
    partirPersona(texto) {
        const partes = String(texto).split('\t');
        if (partes.length > 1) {
            const nombre = partes.slice(1).join(' ').trim();
            return { nombre: nombre || partes[0].trim(), codigo: nombre ? partes[0].trim() : '' };
        }
        return { nombre: partes[0].trim(), codigo: '' };
    }

    textoPersona(p) {
        return p.codigo ? `${p.nombre} (${p.codigo})` : p.nombre;
    }

    descargar(nombreArchivo, texto) {
        // El BOM hace que Windows y Excel reconozcan bien las tildes
        const blob = new Blob(['\ufeff' + texto], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = nombreArchivo;
        document.body.appendChild(enlace);
        enlace.click();
        document.body.removeChild(enlace);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    nombreArchivo(registro, prefijo) {
        const titulo = this.normalizar(registro.titulo || 'sorteo').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'sorteo';
        const dia = (registro.fecha || '').slice(0, 10);
        return `${prefijo}-${titulo}-${dia}.txt`;
    }

    // ===== Textos descargables =====

    textoRegistro(r) {
        const L = [];
        L.push('REGISTRO DEL SORTEO');
        L.push('====================');
        L.push(`Título: ${r.titulo}`);
        L.push(`Fecha de inicio: ${this.formatearFecha(r.fecha)}`);
        L.push(`Última actualización: ${this.formatearFecha(r.actualizado)}`);
        L.push(`Código del registro: ${r.id}`);
        L.push(`Estado: ${r.completo ? 'Completo' : 'En curso (faltaban ganadores por sortear)'}`);
        L.push(`Animación: ${this.nombreAnimacion(r.animacion)}`);
        L.push(`Participantes en el sorteo: ${r.totalParticipantes}` + (r.filtrarDuplicados ? ` (duplicados quitados: ${r.duplicadosQuitados})` : ''));
        L.push(`Ganadores: ${r.ganadores.length} de ${r.ganadoresPrevistos}`);
        L.push(`Suplentes: ${r.suplentesActivados ? 'sí (1 por ganador)' : 'no'}`);
        L.push('');

        L.push('GANADORES');
        L.push('---------');
        r.ganadores.forEach(g => {
            L.push(`${g.posicion}. ${this.textoPersona(g)}` + (g.premio ? ` - Premio: ${g.premio}` : ''));
        });

        if (r.suplentes.length > 0) {
            L.push('');
            L.push('SUPLENTES');
            L.push('---------');
            r.suplentes.forEach((s, i) => {
                L.push(`${i + 1}. ${this.textoPersona(s)}` + (s.respaldaA ? ` - Suplente del Ganador #${s.respaldaA}` : ''));
            });
        }

        if (r.reemplazos.length > 0) {
            L.push('');
            L.push('REEMPLAZOS');
            L.push('----------');
            r.reemplazos.forEach((x, i) => {
                const puesto = x.tipo === 'suplente' ? `Suplente del Ganador #${x.posicion}` : `Ganador #${x.posicion}`;
                const como = x.via === 'promote' ? 'subió su suplente' : 'se sorteó otro participante';
                L.push(`${i + 1}. [${this.formatearFecha(x.fecha)}] ${puesto}: ${this.textoPersona(x.anterior)} -> ${this.textoPersona(x.nuevo)} (${como})`
                    + (x.motivo ? ` - Motivo: ${x.motivo}` : ' - Sin motivo indicado'));
            });
        }

        return L.join('\n') + '\n';
    }

    // ===== Interfaz =====

    iniciarInterfaz() {
        const boton = document.getElementById('historialBtn');
        if (boton) {
            boton.addEventListener('click', (e) => {
                e.preventDefault();
                this.abrir();
            });
        }

        const cerrar = document.getElementById('historialCerrar');
        if (cerrar) cerrar.addEventListener('click', () => this.cerrar());

        if (this.modal) {
            this.modal.addEventListener('click', (e) => {
                if (e.target === this.modal) this.cerrar();
            });
        }

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') this.cerrar();
        });

        if (this.contenido) {
            this.contenido.addEventListener('click', (e) => this.manejarClic(e));
            this.contenido.addEventListener('keydown', (e) => {
                if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.historial-item')) {
                    e.preventDefault();
                    this.manejarClic(e);
                }
            });
            this.contenido.addEventListener('input', (e) => {
                if (e.target.id === 'historialBuscar') {
                    clearTimeout(this.buscarTimer);
                    const texto = e.target.value;
                    this.buscarTimer = setTimeout(() => this.buscar(texto), 200);
                }
            });
        }
    }

    async abrir() {
        this.modal.classList.add('show');
        await this.mostrarLista();
    }

    cerrar() {
        if (this.modal) this.modal.classList.remove('show');
    }

    async manejarClic(e) {
        const accion = e.target.closest('[data-accion]');
        if (accion) {
            const tipo = accion.dataset.accion;
            if (tipo === 'volver') return this.mostrarLista();
            if (tipo === 'descargar-registro') return this.descargarRegistro();
            if (tipo === 'descargar-lista') return this.descargarLista();
            if (tipo === 'eliminar') return this.eliminarActual();
            if (tipo === 'borrar-todo') return this.borrarTodo();
        }

        const persona = e.target.closest('.historial-persona');
        if (persona) {
            const cedula = persona.querySelector('.historial-cedula');
            if (cedula) cedula.hidden = !cedula.hidden;
            return;
        }

        const item = e.target.closest('.historial-item');
        if (item) return this.mostrarDetalle(item.dataset.id);
    }

    async mostrarLista() {
        this.actual = null;
        this.titulo.textContent = 'Historial de sorteos';
        this.contenido.innerHTML = '<p class="historial-nota">Cargando...</p>';

        let registros;
        try {
            registros = await this.listar();
        } catch (error) {
            this.contenido.innerHTML = '<p class="historial-nota historial-error">Tu navegador no permite guardar el historial (por ejemplo, en modo privado).</p>';
            return;
        }

        let html = '<p class="historial-nota">Cada sorteo se guarda solo en este navegador: fecha, participantes, ganadores, suplentes y reemplazos. Sirve como comprobante si alguien reclama.</p>';

        if (registros.length === 0) {
            html += '<p class="historial-vacio">Todavía no hay sorteos guardados. Se guardan solos al mostrar los resultados.</p>';
        } else {
            html += '<ul class="historial-lista">';
            registros.forEach(r => {
                html += `
                <li class="historial-item" data-id="${escapeHTML(r.id)}" tabindex="0" role="button">
                    <div class="historial-item-info">
                        <strong>${escapeHTML(r.titulo)}</strong>
                        <div class="historial-sub">${escapeHTML(this.formatearFecha(r.fecha))} · ${Number(r.totalParticipantes).toLocaleString()} participantes · ${r.ganadores.length} ganador${r.ganadores.length === 1 ? '' : 'es'}</div>
                    </div>
                    <span class="historial-estado ${r.completo ? 'completo' : 'en-curso'}">${r.completo ? 'Completo' : 'En curso'}</span>
                    <i class="fa-solid fa-chevron-right resultado-chevron"></i>
                </li>`;
            });
            html += '</ul>';
            html += '<button type="button" class="btn-cancelar-modal" data-accion="borrar-todo">Borrar todo el historial</button>';
        }

        this.contenido.innerHTML = html;
    }

    listaPersonas(personas, etiqueta) {
        return personas.map((p, i) => {
            const cedula = p.codigo
                ? ` <span class="historial-cedula" hidden>Cédula/Código: ${escapeHTML(p.codigo)}</span>`
                : '';
            return `<li class="historial-persona${p.codigo ? ' con-cedula' : ''}">
                <strong>${escapeHTML(p.nombre)}</strong>${etiqueta ? ` <span class="historial-etiqueta">${escapeHTML(etiqueta(p, i))}</span>` : ''}${cedula}
            </li>`;
        }).join('');
    }

    async mostrarDetalle(id) {
        this.contenido.innerHTML = '<p class="historial-nota">Cargando...</p>';

        let registro, lista;
        try {
            registro = await this.obtener(id);
            lista = await this.obtenerLista(id);
        } catch (error) {
            this.contenido.innerHTML = '<p class="historial-nota historial-error">No se pudo abrir este registro.</p>';
            return;
        }

        if (!registro) return this.mostrarLista();

        this.actual = { registro, lista, listaNorm: lista.map(t => this.normalizar(t)) };
        const r = registro;
        this.titulo.textContent = r.titulo;

        let html = `<button type="button" class="historial-volver" data-accion="volver"><i class="fa-solid fa-arrow-left"></i> Volver al historial</button>`;

        html += `<div class="historial-resumen">
            <div><span>Fecha</span><strong>${escapeHTML(this.formatearFecha(r.fecha))}</strong></div>
            <div><span>Participantes</span><strong>${Number(r.totalParticipantes).toLocaleString()}${r.filtrarDuplicados ? ` (se quitaron ${r.duplicadosQuitados} duplicados)` : ''}</strong></div>
            <div><span>Animación</span><strong>${escapeHTML(this.nombreAnimacion(r.animacion))}</strong></div>
            <div><span>Estado</span><strong>${r.completo ? 'Completo' : 'En curso'}</strong></div>
            <div><span>Suplentes</span><strong>${r.suplentesActivados ? '1 por ganador' : 'No'}</strong></div>
            <div><span>Código</span><strong>${escapeHTML(r.id)}</strong></div>
        </div>`;

        html += `<h4>Ganadores</h4><ul class="historial-personas">${this.listaPersonas(r.ganadores, (g) => g.premio ? `Ganador #${g.posicion} · ${g.premio}` : `Ganador #${g.posicion}`)}</ul>`;

        if (r.suplentes.length > 0) {
            html += `<h4>Suplentes</h4><ul class="historial-personas">${this.listaPersonas(r.suplentes, (s, i) => s.respaldaA ? `Suplente del Ganador #${s.respaldaA}` : `Suplente #${i + 1}`)}</ul>`;
        }

        if (r.reemplazos.length > 0) {
            html += '<h4>Reemplazos</h4><ul class="historial-reemplazos">';
            r.reemplazos.forEach(x => {
                const puesto = x.tipo === 'suplente' ? `Suplente del Ganador #${x.posicion}` : `Ganador #${x.posicion}`;
                const como = x.via === 'promote' ? 'subió su suplente' : 'se sorteó otro participante';
                html += `<li>
                    <div class="historial-sub">${escapeHTML(this.formatearFecha(x.fecha))} · ${escapeHTML(puesto)}</div>
                    <div><s>${escapeHTML(x.anterior.nombre)}</s> → <strong>${escapeHTML(x.nuevo.nombre)}</strong> <span class="historial-etiqueta">${escapeHTML(como)}</span></div>
                    <div class="historial-motivo">${x.motivo ? 'Motivo: ' + escapeHTML(x.motivo) : 'Sin motivo indicado'}</div>
                </li>`;
            });
            html += '</ul>';
        }

        html += `<h4>¿Estaba esta persona en el sorteo?</h4>
            <input type="search" id="historialBuscar" class="historial-buscar" placeholder="Escribe un nombre o cédula" autocomplete="off">
            <div id="historialResultadoBusqueda" class="historial-busqueda"></div>`;

        html += `<p class="historial-nota">Toca un nombre para ver su cédula.</p>
            <div class="historial-acciones">
                <button type="button" class="btn-reemplazar historial-btn-neutro" data-accion="descargar-registro"><i class="fa-solid fa-file-lines"></i> Descargar registro (.txt)</button>
                <button type="button" class="btn-reemplazar historial-btn-neutro" data-accion="descargar-lista"><i class="fa-solid fa-list"></i> Descargar lista de participantes (.txt)</button>
                <button type="button" class="btn-reemplazar" data-accion="eliminar"><i class="fa-solid fa-trash"></i> Eliminar este registro</button>
            </div>`;

        this.contenido.innerHTML = html;
    }

    // Busca en la lista de participantes de ese sorteo (sin importar tildes ni mayúsculas)
    buscar(texto) {
        const salida = document.getElementById('historialResultadoBusqueda');
        if (!salida || !this.actual) return;

        const consulta = this.normalizar(texto).trim();
        if (consulta.length < 2) {
            salida.innerHTML = '';
            return;
        }

        const { registro, lista, listaNorm } = this.actual;
        const coincidencias = [];
        let total = 0;

        for (let i = 0; i < listaNorm.length; i++) {
            if (listaNorm[i].includes(consulta)) {
                total++;
                if (coincidencias.length < 30) coincidencias.push(lista[i]);
            }
        }

        if (total === 0) {
            salida.innerHTML = '<p class="historial-nota historial-error">No hay coincidencias: esa persona NO estaba en la lista de este sorteo.</p>';
            return;
        }

        const mismo = (a, b) => a.nombre === b.nombre && a.codigo === b.codigo;
        const etiquetas = (texto) => {
            const p = this.partirPersona(texto);
            const e = [];
            registro.ganadores.forEach(g => { if (mismo(g, p)) e.push(`Ganador #${g.posicion}`); });
            registro.suplentes.forEach(s => { if (mismo(s, p)) e.push('Suplente'); });
            registro.reemplazos.forEach(x => { if (mismo(x.anterior, p)) e.push('Reemplazado'); });
            return e;
        };

        let html = `<p class="historial-nota">${total.toLocaleString()} coincidencia${total === 1 ? '' : 's'}${total > coincidencias.length ? ` (se muestran ${coincidencias.length})` : ''}:</p><ul class="historial-personas">`;
        coincidencias.forEach(t => {
            const p = this.partirPersona(t);
            const e = etiquetas(t);
            html += `<li class="historial-persona"><strong>${escapeHTML(p.nombre)}</strong>${p.codigo ? ` <span class="historial-sub-inline">${escapeHTML(p.codigo)}</span>` : ''}${e.map(x => ` <span class="historial-etiqueta">${escapeHTML(x)}</span>`).join('')}</li>`;
        });
        html += '</ul>';
        salida.innerHTML = html;
    }

    descargarRegistro() {
        if (!this.actual) return;
        const r = this.actual.registro;
        this.descargar(this.nombreArchivo(r, 'registro-sorteo'), this.textoRegistro(r));
    }

    descargarLista() {
        if (!this.actual) return;
        const r = this.actual.registro;
        this.descargar(this.nombreArchivo(r, 'participantes-sorteo'), this.actual.lista.join('\n') + '\n');
    }

    async eliminarActual() {
        if (!this.actual) return;
        if (!window.confirm('¿Eliminar este registro del historial? Esta acción no se puede deshacer.')) return;

        await this.eliminar(this.actual.registro.id);
        await this.mostrarLista();
    }

    async borrarTodo() {
        if (!window.confirm('¿Borrar TODO el historial de sorteos? Esta acción no se puede deshacer.')) return;

        await this.vaciar();
        await this.mostrarLista();
    }
}

window.historial = new SorteoHistorial();
