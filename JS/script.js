//Code de la aplicación de sorteo
// Escapa texto para mostrarlo de forma segura dentro de HTML (los nombres vienen del usuario)
function escapeHTML(texto) {
    return String(texto)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Caracteres de los bytes 0x80-0xFF en la página de códigos MS-DOS CP850 (archivos .txt antiguos)
const CP850_ALTO = "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´­±‗¾¶§÷¸°¨·¹³²■ ";

class SorteoApp {
    constructor() {
        this.currentWinnerIndex = 0;
        this.totalWinners = 1;
        this.totalAlternates = 0;
        this.participants = [];
        this.allParticipants = [];
        this.originalParticipantsCount = 0; // 👈 NUEVO: Total original importado
        this.winners = [];
        this.alternates = [];
        this.prizes = [];
        this.isRunning = false;
        this.currentNames = [];
        this.sorteoInterval = null;
        this.duration = 5000;
        this.sorteoTitle = '';
        this.filterDuplicates = false;
        this.shownParticipants = [];       // Los que se ven en el cuadro de texto (solo vista previa)
        this.importedParticipants = [];    // Lista COMPLETA importada: es la que realmente se sortea
        this.usingImported = false;        // true mientras el cuadro de texto no se edite a mano
        this.stopCurrentAnimation = null;  // Función que detiene la animación en curso
        this.lastShownName = null;
        this.customLogo = null;            // Logo personalizado (data URL) subido por el usuario
        this.idCounter = 0;                // Para dar un id único a cada participante
        this.cancelCurrentAnimation = null; // Función que cancela la animación en curso (sin sortear)
        this.resultsTimeout = null;        // Aviso pendiente para mostrar los resultados
        this.duplicatesRemoved = 0;        // Duplicados quitados en el sorteo actual
        this.replaced = [];                // Ganadores/suplentes reemplazados (con su motivo)
        this.selectedItem = null;          // Ganador o suplente abierto en la ventana de datos
        this.alternatesEnabled = false;    // Opción "Suplentes (1 por ganador)"
        this.alternateFor = new Map();     // id del suplente -> posición (0, 1, 2...) del ganador al que respalda
        this.backupsUsed = new Set();      // posiciones de ganadores cuyo suplente ya ocupó el puesto
        this.confettiPending = false;      // Hay confeti por lanzar cuando se vea el área de resultados
        this.waitingForClick = false;      // La rueda está lista y espera el clic para girar
        this.soundEnabled = true;          // Sonido de la ruleta (un "tic" al pasar cada segmento)
        this.audioContext = null;
        this.noiseBuffer = null;           // Ruido corto para el "chasquido" del tic (se crea una vez)
        this.audioBlocked = false;         // El navegador no dejó sonar al último intento
        try {
            this.soundEnabled = localStorage.getItem('sorteoSonido') !== 'off';
        } catch (e) {
            // sin almacenamiento: queda activado
        }

        this.initializeEventListeners();
    }

    initializeEventListeners() {
        // Verificar que los elementos existan antes de agregar listeners
        const fileInput = document.getElementById('fileInput');
        if (fileInput) {
            fileInput.addEventListener('change', (e) => this.handleFileUpload(e));
        }

        //volver al inicio con el logo
        const logoPrincipal = document.getElementById('logoPrincipal');
        if (logoPrincipal) {
            logoPrincipal.addEventListener('click', () => {
                this.goBackToMain();
            });
        }

        // Botón limpiar todo
        const clearBtn = document.getElementById('clearBtn');
        if (clearBtn) {
            clearBtn.addEventListener('click', () => this.clearAll());
        }

        // Botón iniciar sorteo
        const startBtn = document.getElementById('startBtn');
        if (startBtn) {
            startBtn.addEventListener('click', () => this.showConfigModal());
        }

        // Modal de configuración
        const cancelConfig = document.getElementById('cancelConfig');
        if (cancelConfig) {
            cancelConfig.addEventListener('click', () => this.hideConfigModal());
        }

        // Confirmar configuración
        const confirmConfig = document.getElementById('confirmConfig');
        if (confirmConfig) {
            confirmConfig.addEventListener('click', () => this.startSorteoSetup());
        }

        // Compartir ganadores
        const compartir = document.getElementById('compartir');
        if (compartir) {
            compartir.addEventListener('click', () => this.compartir());
        }

        // Logo personalizado
        const logoInput = document.getElementById('logoInput');
        if (logoInput) {
            logoInput.addEventListener('change', (e) => this.handleLogoUpload(e));
        }
        const removeLogoBtn = document.getElementById('removeLogoBtn');
        if (removeLogoBtn) {
            removeLogoBtn.addEventListener('click', () => this.removeLogo());
        }

        // Cambiar color primario
        const primaryColor = document.getElementById('primaryColor');
        if (primaryColor) {
            primaryColor.addEventListener('input', (e) => this.updateColors(e.target.value));
        }

        // Cambiar color primario (input texto)
        const primaryColorText = document.getElementById('primaryColorText');
        if (primaryColorText) {
            primaryColorText.addEventListener('input', (e) => this.updateColors(e.target.value));
        }

        // Página del sorteo
        const backBtn = document.getElementById('backBtn');
        if (backBtn) {
            backBtn.addEventListener('click', () => this.goBackToMain());
        }

        // Iniciar sorteo
        const startSorteoBtn = document.getElementById('startSorteoBtn');
        if (startSorteoBtn) {
            document.getElementById('addGanador').classList.add('hidden');
            startSorteoBtn.addEventListener('click', () => this.startSorteo());
        }

        // Detener sorteo
        const stopSorteoBtn = document.getElementById('stopSorteoBtn');
        if (stopSorteoBtn) {
            stopSorteoBtn.addEventListener('click', () => this.stopSorteo());
        }

        // Nuevo sorteo
        const newSorteoBtn = document.getElementById('newSorteoBtn');
        if (newSorteoBtn) {
            newSorteoBtn.addEventListener('click', () => this.resetSorteo());
        }

        // Botón "Próximo participante"
        const proxParticipantBtn = document.getElementById('proxParticipant');
        if (proxParticipantBtn) {
            proxParticipantBtn.addEventListener('click', () => this.continuarSorteo());
        }

        // Reabrir configuración
        const openConfigBtn = document.getElementById('openConfig');
        if (openConfigBtn) {
            openConfigBtn.addEventListener('click', () => this.showConfigModal());
        }

        // Exportar resultados
        const exportResults = document.getElementById('exportResults');
        if (exportResults) {
            exportResults.addEventListener('click', () => this.exportResults());
        }

        // Añadir ganador
        const addGanadorBtn = document.getElementById('addGanador');
        if (addGanadorBtn) {
            addGanadorBtn.addEventListener('click', () => {
                this.showPremioNuevoModal();
            });
        }

        // Modal añadir premio al nuevo ganador
        document.getElementById('premioNuevoCancelar')?.addEventListener('click', () => {
            document.getElementById('premioNuevoModal').classList.remove('show');
        });

        document.getElementById('premioNuevoAceptar')?.addEventListener('click', () => {
            this.confirmarPremioNuevo();
        });

        // Resultados: clic en un ganador o suplente para ver sus datos y poder reemplazarlo
        const resultadosList = document.getElementById('resultadosList');
        if (resultadosList) {
            resultadosList.addEventListener('click', (e) => this.handleResultClick(e));
            resultadosList.addEventListener('keydown', (e) => {
                if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('.resultado-clickable')) {
                    e.preventDefault();
                    this.handleResultClick(e);
                }
            });
        }

        document.getElementById('detalleCerrar')?.addEventListener('click', () => this.closeReplaceModals());
        document.getElementById('detalleReemplazar')?.addEventListener('click', () => this.askReplace());
        document.getElementById('reemplazarCerrar')?.addEventListener('click', () => this.closeReplaceModals());
        document.getElementById('reemplazarCancelar')?.addEventListener('click', () => this.closeReplaceModals());
        document.getElementById('reemplazarConfirmar')?.addEventListener('click', () => this.confirmReplace());

        // Cerrar al hacer clic fuera de la ventana o con la tecla Escape
        ['detalleModal', 'reemplazarModal'].forEach(id => {
            const overlay = document.getElementById(id);
            if (overlay) {
                overlay.addEventListener('click', (e) => {
                    if (e.target === overlay) this.closeReplaceModals();
                });
            }
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') this.closeReplaceModals();
        });

        // Confeti: se lanza cuando el área de resultados entra en pantalla
        window.addEventListener('scroll', () => this.checkConfetti(), { passive: true });
        window.addEventListener('resize', () => this.checkConfetti());

        // Actualizar participantes cuando cambie el textarea
        const participantsInput = document.getElementById('participantsInput');
        if (participantsInput) {
            participantsInput.addEventListener('input', () => {
                // Si el usuario edita el cuadro, deja de usarse la lista importada completa
                if (this.usingImported) {
                    this.usingImported = false;
                    this.warnIfEditedPreview(participantsInput.value);
                }
                this.parseParticipantsFromTextarea(participantsInput.value);
            });
        }
    }

    // Confirmar premio para el nuevo ganador
    showPremioNuevoModal() {
        document.getElementById('premioNuevoInput').value = "";
        document.getElementById('premioNuevoModal').classList.add('show');
    }

    // Confirmar premio para el nuevo ganador
    confirmarPremioNuevo() {
        const premio = document.getElementById('premioNuevoInput').value.trim();

        document.getElementById('premioNuevoModal').classList.remove('show');

        // Añadir un nuevo ganador con su premio
        this.realAddGanador(premio);
    }

    // Función para manejar la carga de archivos
    handleFileUpload(event) {
        const input = event.target;
        const file = input.files[0];
        if (!file) return;

        const mensaje = document.getElementById('mensajeImportacion');
        if (mensaje) {
            mensaje.className = 'cargando mostrar';
            mensaje.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Se esta importando el archivo...';
        }

        const reader = new FileReader();

        reader.onload = (e) => {
            // Detectar la codificación del archivo (UTF-8, Windows o MS-DOS)
            let content = this.decodeFileContent(e.target.result);

            // Corregir caracteres mal codificados que representan Ñ
            content = this.fixEncodingIssues(content);

            this.parseParticipants(content, file.name);

            // Mostrar solo un preview de las primeras líneas
            this.renderParticipantsPreview();

            if (mensaje) {
                mensaje.className = 'exito mostrar';
                mensaje.innerHTML = `<i class="fa-solid fa-circle-check"></i> Se importaron <strong>${this.importedParticipants.length.toLocaleString()}</strong> participantes.`;
            }
        };

        reader.onerror = () => {
            if (mensaje) {
                mensaje.className = 'error mostrar';
                mensaje.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i> Error al leer el archivo.';
            }
        };

        reader.readAsArrayBuffer(file);
    }

    // Convierte los bytes del archivo en texto, detectando la codificación
    decodeFileContent(buffer) {
        const bytes = new Uint8Array(buffer);

        try {
            // UTF-8 válido (lo más común)
            return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        } catch (e) {
            // No es UTF-8: archivo de Windows (ANSI) o de MS-DOS (CP850).
            // Se compara cómo estarían escritas la ñ y la Ñ en cada codificación.
            let dos = 0;
            let win = 0;
            for (let i = 0; i < bytes.length; i++) {
                const b = bytes[i];
                if (b === 0xA4 || b === 0xA5) dos++;        // ñ, Ñ en CP850
                else if (b === 0xF1 || b === 0xD1) win++;   // ñ, Ñ en Windows-1252
            }

            if (dos > win) {
                return Array.from(bytes, b => (b < 128 ? String.fromCharCode(b) : CP850_ALTO[b - 128])).join('');
            }
            return new TextDecoder('windows-1252').decode(bytes);
        }
    }

    // Renderizar vista previa de participantes
    renderParticipantsPreview() {
        const textarea = document.getElementById('participantsInput');
        const maxLines = 10000;
        
        // Array para almacenar los participantes ya mostrados
        this.shownParticipants = [];
        
        // Obtener 10000 participantes aleatorios
        const randomSelection = this.getRandomParticipants(maxLines);
        this.shownParticipants.push(...randomSelection);
        
        const preview = randomSelection
            .map(p => p.name)
            .join('\n');
            
            textarea.value = preview;
            
            // Texto para avisar que se cargaron más
            const summary = document.getElementById('participantsSummary');
            if (summary) {
            const shown = Math.min(maxLines, this.participants.length);
            const total = this.participants.length;
            summary.innerHTML = `
            Mostrando ${shown.toLocaleString()} de ${total.toLocaleString()} participantes. Los ${total.toLocaleString()} participan en el sorteo.
            `;
            summary.style.display = "block";
        }
        
        // Mostrar botón "Ver más" si hay más participantes
        this.toggleVerMas();
    }

    // Avisar cuando se edita a mano una lista importada que no se está mostrando completa
    warnIfEditedPreview(textValue) {
        const linesInBox = (textValue || '').split(/\r?\n/).filter(l => l.trim() !== '').length;
        const summary = document.getElementById('participantsSummary');
        if (summary && this.importedParticipants.length > linesInBox) {
            summary.innerHTML = `
            Editaste la lista: solo se sortearán los nombres que aparecen en el cuadro de texto (no los ${this.importedParticipants.length.toLocaleString()} del archivo).
            `;
            summary.style.display = "block";
        }
        this.toggleVerMas();
    }
    
    // Función para parsear participantes desde el contenido del archivo
    parseParticipants(content, filename) {
        const tempParticipants = [];
        const lines = content.split(/\r?\n/).filter(l => l.trim() !== '');

        lines.forEach(line => {
            const displayName = this.parseLine(line);

            if (displayName) {
                tempParticipants.push({ id: this.newId(), name: displayName });
            }
        });

        this.participants = tempParticipants;
        
        // 👇 GUARDAR EL TOTAL ORIGINAL IMPORTADO
        this.originalParticipantsCount = tempParticipants.length;

        // La lista completa importada es la que se sortea; el cuadro de texto es solo una vista previa
        this.importedParticipants = [...tempParticipants];
        this.usingImported = tempParticipants.length > 0;
        this.shownParticipants = [];

        this.visibleCount = 100;
        this.mostrarPrimeros();

        document.getElementById("participantsCount").textContent =
            `${this.participants.length.toLocaleString()} participantes cargados`;

    }
    
    // Función para corregir problemas de codificación
    fixEncodingIssues(text) {
        // Reemplazar caracteres mal codificados por Ñ/ñ
        // Detectar si el caracter problemático está en mayúscula o minúscula según el contexto
        return text
            .replace(/�/g, (match, offset, string) => {
                // Si el caracter anterior es mayúscula o es inicio de palabra, usar Ñ
                if (offset === 0 || /[^a-záéíóú]/.test(string[offset - 1])) {
                    return 'Ñ';
                }
                return 'ñ';
            })
            .replace(/¥/g, (match, offset, string) => {
                if (offset === 0 || /[^a-záéíóú]/.test(string[offset - 1])) {
                    return 'Ñ';
                }
                return 'ñ';
            })
            .replace(/¤/g, (match, offset, string) => {
                if (offset === 0 || /[^a-záéíóú]/.test(string[offset - 1])) {
                    return 'Ñ';
                }
                return 'ñ';
            });
    }

    // Obtener participantes aleatorios sin repetir los ya mostrados (solo para la vista previa)
    getRandomParticipants(count) {
        const shownIds = new Set((this.shownParticipants || []).map(p => p.id));
        const notShown = this.participants.filter(p => !shownIds.has(p.id));

        if (notShown.length === 0) return [];

        return this.secureSample(notShown, count);
    }

    // Límite actual de participantes mostrados / optimizacion
    verMas() {
        const textarea = document.getElementById('participantsInput');
        const maxLines = 100;

        // Obtener 100 participantes aleatorios nuevos
        const newRandom = this.getRandomParticipants(maxLines);

        if (newRandom.length === 0) {
            alert('Ya se han mostrado todos los participantes');
            return;
        }

        // Agregar a los ya mostrados
        this.shownParticipants.push(...newRandom);

        // Agregar al textarea (no reemplazar, sino añadir)
        const currentContent = textarea.value;
        const newContent = newRandom.map(p => p.name).join('\n');

        textarea.value = currentContent + '\n' + newContent;

        // Actualizar resumen
        const summary = document.getElementById('participantsSummary');
        if (summary) {
            summary.innerHTML = `
            Mostrando ${this.shownParticipants.length.toLocaleString()} de ${this.participants.length.toLocaleString()} participantes. Los ${this.participants.length.toLocaleString()} participan en el sorteo.
        `;
        }

        // Actualizar botón
        this.toggleVerMas();
    }

    // Mostrar solo los primeros 100 al comienzo
    mostrarPrimeros() {
        const visibles = this.participants.slice(0, this.visibleCount);
        document.getElementById('participantsInput').value =
            visibles.map(p => p.name).join('\n');

        this.toggleVerMas();
    }

    // Mostrar u ocultar el botón según lo que falte por mostrar
    toggleVerMas() {
        const btn = document.getElementById("VerMas");
        if (!btn) return;

        // Si ya se mostraron todos o no hay participantes para mostrar
        if (!this.usingImported || !this.shownParticipants || this.shownParticipants.length >= this.participants.length) {
            btn.style.display = "none"; // Ya no hay más que mostrar
        } else {
            btn.style.display = "inline-block"; // Aún hay más
        }
    }

    // Función para limpiar todos los datos
    clearAll() {
        document.getElementById('participantsInput').value = '';
        document.getElementById('fileInput').value = '';
        this.participants = [];
        this.importedParticipants = [];
        this.usingImported = false;
        this.shownParticipants = [];
        this.originalParticipantsCount = 0; // 👈 RESETEAR contador original
        this.visibleCount = 100;

        // Ocultar el mensaje de resumen
        const summary = document.getElementById('participantsSummary');
        if (summary) {
            summary.style.display = 'none';
            summary.innerHTML = '';
        }

        // Ocultar el botón "Ver más"
        const btnVerMas = document.getElementById('VerMas');
        if (btnVerMas) {
            btnVerMas.style.display = 'none';
        }

        // Ocultar el mensaje de importación
        const mensajeImportacion = document.getElementById('mensajeImportacion');
        if (mensajeImportacion) {
            mensajeImportacion.className = '';
            mensajeImportacion.innerHTML = '';
        }

        this.showMessage('success', 'Datos limpiados correctamente');
    }

    // Función para mostrar el modal de configuración
    showConfigModal() {
        const textareaContent = document.getElementById('participantsInput').value;
        if (this.usingImported && this.importedParticipants.length > 0) {
            // Lista importada completa (el cuadro de texto solo muestra una parte)
            this.participants = [...this.importedParticipants];
        } else {
            this.parseParticipantsFromTextarea(textareaContent);
        }


        if (this.participants.length === 0) {
            alert('Debes ingresar al menos un participante');
            return;
        }

        this.sorteoTitle = document.getElementById('sorteoTitle').value || 'Mi Sorteo';
        const modalTitle = document.getElementById('modalTitle');
        if (modalTitle) {
            modalTitle.value = this.sorteoTitle;
        }
        document.getElementById('configModal').classList.add('show');
    }

    // Función para parsear participantes desde el textarea
    parseParticipantsFromTextarea(content) {
        if (!content || content.trim() === '') {
            this.participants = [];
            return;
        }

        const tempParticipants = [];
        const lines = content.split(/\r?\n/).filter(l => l.trim() !== '');

        lines.forEach(line => {
            const displayName = this.parseLine(line);

            if (displayName) {
                tempParticipants.push({ id: this.newId(), name: displayName });
            }
        });

        this.participants = tempParticipants;
    }

    // Id único para cada participante
    newId() {
        this.idCounter++;
        return this.idCounter;
    }

    // Divide una línea en columnas: separadas por tabulación o por coma (respetando las comillas)
    splitColumns(line) {
        if (line.includes('\t')) {
            return line.split('\t').map(c => c.trim());
        }

        const cols = [];
        let current = '';
        let inQuotes = false;

        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (ch === '"') {
                if (inQuotes && line[i + 1] === '"') {
                    current += '"';
                    i++;
                } else {
                    inQuotes = !inQuotes;
                }
            } else if (ch === ',' && !inQuotes) {
                cols.push(current.trim());
                current = '';
            } else {
                current += ch;
            }
        }
        cols.push(current.trim());

        return cols;
    }

    // Convierte una línea en el texto del participante: "codigo<TAB>nombre" (o solo el texto).
    // La primera columna es el código; el resto de columnas forman el nombre.
    parseLine(line) {
        const cols = this.splitColumns(line.trim()).map(c => c.replace(/(^"|"$)/g, '').trim());
        const codigo = cols[0] || '';
        const nombre = cols.slice(1).filter(c => c !== '').join(' ');

        return nombre ? `${codigo}\t${nombre}` : codigo;
    }

    // Quita las entradas repetidas (mismo código y nombre, sin importar mayúsculas ni tildes). Deja la primera.
    removeDuplicates(list) {
        const seen = new Set();
        const result = [];

        list.forEach(p => {
            const key = p.name
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/\s+/g, ' ')
                .trim()
                .toLowerCase();

            if (!seen.has(key)) {
                seen.add(key);
                result.push(p);
            }
        });

        return result;
    }

    // Deja la pantalla del sorteo lista para empezar de nuevo: sin animaciones, avisos ni resultados anteriores
    resetSorteoUI() {
        if (typeof this.cancelCurrentAnimation === 'function') {
            this.cancelCurrentAnimation();
        }
        this.cancelCurrentAnimation = null;
        this.stopCurrentAnimation = null;
        clearInterval(this.sorteoInterval);
        this.sorteoInterval = null;
        clearTimeout(this.resultsTimeout);
        this.resultsTimeout = null;
        this.isRunning = false;
        this.waitingForClick = false;

        const premioModal = document.getElementById('premioNuevoModal');
        if (premioModal) premioModal.classList.remove('show');

        this.closeReplaceModals();
        this.replaced = [];
        this.alternateFor = new Map();
        this.backupsUsed = new Set();
        this.confettiPending = false;

        document.getElementById('startSorteoBtn').classList.remove('hidden');
        document.getElementById('stopSorteoBtn').classList.add('hidden');
        document.getElementById('newSorteoBtn').classList.add('hidden');
        document.getElementById('progressBar').classList.add('hidden');
        document.getElementById('resultados').classList.add('hidden');
        document.getElementById('proxParticipant').classList.add('hidden');
        document.getElementById('exportResults').classList.add('hidden');
        document.getElementById('addGanador').classList.add('hidden');

        document.getElementById('resultadosList').innerHTML = '';

        const display = document.getElementById('sorteoDisplay');
        display.innerHTML = `
            <h2>¡Listo para sortear!</h2>
            <p style="color: var(--text-muted); margin-top: 10px;">
                Presiona "Comenzar Sorteo" cuando estés listo
            </p>
        `;

        document.getElementById('progressFill').style.width = '0%';
    }

    // Función para ocultar el modal de configuración
    hideConfigModal() {
        document.getElementById('configModal').classList.remove('show');
    }

    // Función para iniciar la configuración del sorteo
    startSorteoSetup() {
        const winnersCount = parseInt(document.getElementById('winnersCount').value) || 1;
        // Con la opción activada hay un suplente por cada ganador
        const alternatesCount = this.alternatesEnabled ? winnersCount : 0;

        // Si está activado "Filtrar Duplicados", se quitan las entradas repetidas
        const pool = this.filterDuplicates ? this.removeDuplicates(this.participants) : this.participants;

        if (winnersCount + alternatesCount > pool.length) {
            alert('La cantidad total de ganadores y suplentes no puede superar el número de participantes'
                + (this.filterDuplicates ? ` (sin duplicados quedan ${pool.length})` : ''));
            return;
        }

        this.duplicatesRemoved = this.participants.length - pool.length;
        this.participants = [...pool];

        this.totalWinners = winnersCount;
        this.totalAlternates = alternatesCount;
        this.currentWinnerIndex = 0;
        this.duration = (parseInt(document.getElementById('duration').value) || 5) * 1000;
        this.animationType = document.getElementById('animationType').value;

        const modalTitle = document.getElementById('modalTitle');
        this.sorteoTitle = modalTitle ? modalTitle.value || 'Mi Sorteo' : 'Mi Sorteo';

        const prizesInput = document.getElementById('prizesInput');
        const prizesText = prizesInput ? prizesInput.value : '';
        this.prizes = prizesText.split('\n').filter(p => p.trim()).slice(0, winnersCount);

        // 👇 Guardamos copia de participantes originales
        this.allParticipants = [...this.participants];
        
        // 👇 Total de participantes que entran a ESTE sorteo (se usa al exportar y compartir)
        this.originalParticipantsCount = this.participants.length;

        // Identificador del registro de este sorteo en el historial
        this.sorteoId = `sorteo-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
        this.sorteoStartedAt = new Date().toISOString();
        this.historyListSaved = false;
        
        this.winners = [];
        this.alternates = [];
        this.replaced = [];
        this.alternateFor = new Map();
        this.backupsUsed = new Set();

        this.hideConfigModal();
        this.showSorteoPage();

        // Con la ruleta, la rueda se muestra de inmediato (sin pulsar "Comenzar Sorteo")
        if (this.animationType === 'ruleta') {
            this.unlockAudio(false);   // este clic habilita el audio del navegador
            this.startSorteo();
        }
    }

    // Función para mostrar la página del sorteo
    showSorteoPage() {
        document.getElementById('mainPage').classList.add('hidden');
        document.getElementById('containerHelp').classList.add('hidden');
        document.getElementById('footerPage').classList.add('hidden');
        document.getElementById('redes').classList.add('hidden');
        document.getElementById('sorteoPage').classList.add('show');

        document.getElementById('sorteoTitleDisplay').textContent = this.sorteoTitle;

        // Contador de participantes (sirve tanto para listas importadas como escritas a mano)
        const participantsCount = document.getElementById('participantsCount');
        if (participantsCount) {
            let texto = `${this.participants.length.toLocaleString()} participantes cargados`;
            if (this.duplicatesRemoved > 0) {
                texto += ` (se quitaron ${this.duplicatesRemoved.toLocaleString()} duplicados)`;
            }
            participantsCount.textContent = texto;
        }
    }

    // Función para regresar a la página principal
    goBackToMain() {
        this.resetSorteoUI();
        document.getElementById('sorteoPage').classList.remove('show');
        document.getElementById('footerPage').classList.remove('hidden');
        document.getElementById('mainPage').classList.remove('hidden');
        document.getElementById('containerHelp').classList.remove('hidden');
        document.getElementById('redes').classList.remove('hidden');
        //resetar consola
        console.clear();
        console.log('Tema actual: light');
    }

    // Función para actualizar colores
    updateColors(color) {
        if (color.startsWith('#')) {
            document.documentElement.style.setProperty('--green', color);
            document.getElementById('primaryColor').value = color;
            document.getElementById('primaryColorText').value = color;
        }
    }

    // Función para manejar la carga del logo personalizado
    handleLogoUpload(event) {
        const input = event.target;
        const file = input.files[0];
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            alert('Selecciona un archivo de imagen (PNG, JPG, WEBP...).');
            input.value = '';
            return;
        }

        const reader = new FileReader();

        reader.onerror = () => {
            alert('No se pudo leer la imagen. Intenta con otro archivo.');
            input.value = '';
        };

        reader.onload = (e) => {
            const img = new Image();

            img.onerror = () => {
                alert('No se pudo abrir la imagen. Intenta con otro archivo.');
                input.value = '';
            };

            img.onload = () => {
                const srcW = img.naturalWidth;
                const srcH = img.naturalHeight;

                if (!srcW || !srcH) {
                    alert('No se pudo abrir la imagen. Intenta con otro archivo.');
                    input.value = '';
                    return;
                }

                // Reducir el tamaño (máx. 800 px del lado mayor) para poder guardarla y compartirla sin problemas
                const MAX_SIDE = 800;
                const scale = Math.min(1, MAX_SIDE / Math.max(srcW, srcH));
                const w = Math.max(1, Math.round(srcW * scale));
                const h = Math.max(1, Math.round(srcH * scale));

                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');

                // PNG/WEBP/GIF conservan la transparencia; JPG se guarda con fondo blanco
                const asJpeg = file.type === 'image/jpeg';
                if (asJpeg) {
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, w, h);
                }
                ctx.drawImage(img, 0, 0, w, h);

                this.customLogo = canvas.toDataURL(asJpeg ? 'image/jpeg' : 'image/png', 0.9);
                this.applyCustomLogo(file.name);

                // Permitir volver a elegir el mismo archivo
                input.value = '';
            };

            img.src = e.target.result;
        };

        reader.readAsDataURL(file);
    }

    // Mostrar el logo personalizado en la pantalla del sorteo y avisar en el botón
    applyCustomLogo(fileName) {
        const logo = document.getElementById('logo-cargado');
        if (logo && this.customLogo) {
            logo.src = this.customLogo;
            logo.alt = 'Logo personalizado';
        }

        const text = document.getElementById('logoUploadText');
        if (text) {
            const name = fileName || 'Logo personalizado';
            text.textContent = 'Logo cargado: ' + (name.length > 22 ? name.slice(0, 19) + '...' : name);
        }

        const removeBtn = document.getElementById('removeLogoBtn');
        if (removeBtn) removeBtn.style.display = 'block';
    }

    // Quitar el logo personalizado y volver al logo por defecto (según el tema)
    removeLogo() {
        this.customLogo = null;

        const theme = document.body.getAttribute('data-theme') || 'light';
        const logo = document.getElementById('logo-cargado');

        if (typeof aplicarLogos === 'function') {
            aplicarLogos(theme);
        } else if (logo) {
            logo.src = theme === 'dark' ? 'MEDIA/Logo-Blanco.webp' : 'MEDIA/Logo-Normal.webp';
        }
        if (logo) logo.alt = 'Rifaíto';

        const text = document.getElementById('logoUploadText');
        if (text) text.textContent = 'Subir';

        const removeBtn = document.getElementById('removeLogoBtn');
        if (removeBtn) removeBtn.style.display = 'none';
    }

    // Iniciar sorteo
    startSorteo() {
        if (this.isRunning) return;
        clearTimeout(this.resultsTimeout);
        this.isRunning = true;
        this.currentNames = [...this.participants];

        // Ocultar/mostrar botones
        document.getElementById('startSorteoBtn').classList.add('hidden');
        document.getElementById('newSorteoBtn').classList.add('hidden');
        document.getElementById('proxParticipant').classList.add('hidden');
        // "Añadir ganador" solo aparece cuando el sorteo ya terminó (no durante la animación)
        document.getElementById('addGanador').classList.add('hidden');
        document.getElementById('stopSorteoBtn').classList.remove('hidden');
        document.getElementById('progressBar').classList.remove('hidden');
        //document.getElementById('openConfig').classList.add('hidden');

        // Ver qué animación está seleccionada
        const animationType = document.getElementById('animationType').value;

        if (animationType === 'ruleta') {
            this.runRuletaAnimation(); // Ruleta de la fortuna
        } else if (animationType === 'regresiva') {
            this.runCountdownAnimation(); // Cuenta regresiva
        } else {
            this.runSorteoAnimation(); // Nombres giratorios
        }
    }

    // Continuar con el siguiente ganador
    continuarSorteo() {
        if (this.isRunning) return;
        clearTimeout(this.resultsTimeout);

        // Ocultar botón "Próximo participante"
        document.getElementById('proxParticipant').classList.add('hidden');

        // Mostrar barra de progreso nuevamente
        document.getElementById('progressBar').classList.remove('hidden');

        // Resetear barra
        document.getElementById('progressFill').style.width = '0%';

        // Iniciar animación para el siguiente ganador
        this.isRunning = true;
        this.currentNames = [...this.participants];

        const animationType = document.getElementById('animationType').value;

        if (animationType === 'ruleta') {
            this.runRuletaAnimation(); // Ruleta de la fortuna
        } else if (animationType === 'regresiva') {
            this.runCountdownAnimation(); // Cuenta regresiva
        } else {
            this.runSorteoAnimation(); // Nombres giratorios
        }
    }

    // ===== Aleatoriedad segura =====
    // Número decimal en [0, 1) de 53 bits, con el generador criptográfico del navegador
    secureRandom() {
        const cryptoObj = (typeof window !== 'undefined' && window.crypto) || null;
        if (cryptoObj && cryptoObj.getRandomValues) {
            const a = new Uint32Array(2);
            cryptoObj.getRandomValues(a);
            return ((a[0] >>> 5) * 67108864 + (a[1] >>> 6)) / 9007199254740992;
        }
        return Math.random();
    }

    // Entero aleatorio en [0, max)
    secureInt(max) {
        return Math.floor(this.secureRandom() * max);
    }

    // Mezcla Fisher-Yates (uniforme). Devuelve una copia nueva.
    secureShuffle(list) {
        const arr = [...list];
        for (let i = arr.length - 1; i > 0; i--) {
            const j = this.secureInt(i + 1);
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    }

    // Elige k elementos distintos al azar (uniforme) sin mezclar toda la lista: rápido incluso con cientos de miles
    secureSample(list, k) {
        const n = list.length;
        const count = Math.min(k, n);
        const swapped = new Map();
        const result = [];

        for (let i = 0; i < count; i++) {
            const j = i + this.secureInt(n - i);
            const valueJ = swapped.has(j) ? swapped.get(j) : j;
            const valueI = swapped.has(i) ? swapped.get(i) : i;
            swapped.set(j, valueI);
            result.push(list[valueJ]);
        }

        return result;
    }

    // Elige los suplentes AL AZAR entre quienes siguen disponibles.
    // Se llama cuando ya salió el último ganador.
    assignAlternates() {
        if (!this.alternatesEnabled) return;

        // Posiciones de ganador que todavía no tienen suplente (y cuyo suplente no se haya usado ya)
        const taken = new Set([...this.alternateFor.values(), ...this.backupsUsed]);
        const slots = [];
        for (let w = 0; w < this.totalWinners; w++) {
            if (!taken.has(w)) slots.push(w);
        }
        if (slots.length === 0) return;

        const takenIds = new Set([
            ...this.winners.map(w => w.id),
            ...this.alternates.map(a => a.id)
        ]);
        const pool = this.participants.filter(p => !takenIds.has(p.id));
        const picked = this.secureSample(pool, slots.length);

        // Cada suplente respalda a un ganador distinto, en orden
        picked.forEach((person, i) => {
            this.alternateFor.set(person.id, slots[i]);
        });
        this.alternates.push(...picked);

        const pickedIds = new Set(picked.map(p => p.id));
        this.participants = this.participants.filter(p => !pickedIds.has(p.id));
    }

    // Cuántos ganadores (de las primeras totalW posiciones) aún no tienen suplente asignado
    pendingAlternateSlots(totalW = this.totalWinners) {
        if (!this.alternatesEnabled) return 0;

        const taken = new Set([...this.alternateFor.values(), ...this.backupsUsed]);
        let pending = 0;
        for (let w = 0; w < totalW; w++) {
            if (!taken.has(w)) pending++;
        }
        return pending;
    }

    // Suplente del ganador en la posición dada (o null)
    findBackup(winnerIndex) {
        return this.alternates.find(a => this.alternateFor.get(a.id) === winnerIndex) || null;
    }

    // Texto que indica a qué ganador respalda un suplente
    alternateLabel(alternate, index) {
        const w = this.alternateFor.get(alternate.id);
        return w !== undefined ? `Suplente del Ganador #${w + 1}` : `Suplente #${index + 1}`;
    }

    // Finalizar sorteo con TODOS los ganadores (para Cuenta Regresiva)
    finishSorteoMultiple() {
        clearInterval(this.sorteoInterval);
        this.sorteoInterval = null;
        this.stopCurrentAnimation = null;
        this.cancelCurrentAnimation = null;
        this.isRunning = false;

        const alreadySelectedIds = new Set([
            ...this.winners.map(w => w.id),
            ...this.alternates.map(a => a.id)
        ]);

        const available = this.participants.filter(p => !alreadySelectedIds.has(p.id));

        if (available.length === 0) {
            const displayEmpty = document.getElementById('sorteoDisplay');
            displayEmpty.innerHTML = `<div class="ganador">No hay participantes disponibles</div>`;
            document.getElementById('stopSorteoBtn').classList.add('hidden');
            document.getElementById('progressBar').classList.add('hidden');
            document.getElementById('addGanador').classList.remove('hidden');
            return;
        }

        // Seleccionar TODOS los ganadores restantes de una vez (mezcla uniforme)
        const ganadoresRestantes = this.totalWinners - this.currentWinnerIndex;
        const nuevosGanadores = this.secureSample(available, ganadoresRestantes);

        // Agregar todos los ganadores
        nuevosGanadores.forEach(winner => {
            if (!this.winners.some(w => w.id === winner.id)) {
                this.winners.push(winner);
            }
        });

        // Quitar a los ganadores de la lista de participantes
        const usedIds = new Set(nuevosGanadores.map(w => w.id));
        this.participants = this.participants.filter(p => !usedIds.has(p.id));

        // Ya salieron todos los ganadores: sortear los suplentes al azar
        this.assignAlternates();

        // Mostrar TODOS los ganadores en pantalla
        const display = document.getElementById('sorteoDisplay');
        let ganadoresHTML = nuevosGanadores.map(winner =>
            `<div class="ganador" style="margin: 10px 0; font-size: 2.5rem;">${escapeHTML(this.displayLabel(winner.name))}</div>`
        ).join('');

        display.innerHTML = `
        <div style="text-align: center;">
            ${ganadoresHTML}
        </div>
    `;

        document.getElementById('stopSorteoBtn').classList.add('hidden');
        document.getElementById('progressBar').classList.add('hidden');

        // Marcar que ya se seleccionaron todos
        this.currentWinnerIndex = this.totalWinners;

        // Mostrar resultados finales
        this.resultsTimeout = setTimeout(() => {
            this.showResults();
            this.queueConfetti();
            this.registrarHistorial();
            document.getElementById('newSorteoBtn').classList.remove('hidden');
            document.getElementById('exportResults').classList.remove('hidden');
            document.getElementById('addGanador').classList.remove('hidden');
        }, 2000);
    }

    // Función para ejecutar la animación Cuenta Regresiva
    runCountdownAnimation() {
        const display = document.getElementById('sorteoDisplay');
        const progressFill = document.getElementById('progressFill');

        const totalSeconds = Math.max(1, this.duration / 1000);
        let remaining = Math.ceil(totalSeconds);
        let finished = false;

        display.innerHTML = `<div class="cuenta-regresiva">${remaining}</div>`;
        progressFill.style.width = "0%";

        const startTime = Date.now();

        // Termina la animación una sola vez (por tiempo o por el botón Detener)
        const finish = () => {
            if (finished) return;
            finished = true;
            clearInterval(interval);
            progressFill.style.width = "100%";
            this.stopCurrentAnimation = null;
            this.finishSorteoMultiple();
        };

        const interval = setInterval(() => {
            const elapsed = (Date.now() - startTime) / 1000;
            remaining = Math.ceil(totalSeconds - elapsed);

            const progress = Math.min((elapsed / totalSeconds) * 100, 100);
            progressFill.style.width = `${progress}%`;

            if (remaining > 0 && elapsed < totalSeconds - 0.05) {
                display.innerHTML = `<div class="cuenta-regresiva">${remaining}</div>`;
            } else {
                finish();
            }
        }, 1000);

        this.stopCurrentAnimation = finish;
        this.cancelCurrentAnimation = () => {
            finished = true;
            clearInterval(interval);
        };
    }

    // Función para ejecutar la animación Nombres Giratorios
    runSorteoAnimation() {
        const display = document.getElementById('sorteoDisplay');
        const startTime = Date.now();

        this.lastShownName = null;

        // Termina la animación una sola vez (por tiempo o por el botón Detener).
        // El ganador es SIEMPRE el último nombre que se mostró en pantalla.
        const finish = () => {
            if (this.sorteoInterval === null) return; // ya finalizó
            clearInterval(this.sorteoInterval);
            this.sorteoInterval = null;
            this.stopCurrentAnimation = null;
            this.finishSorteo(this.lastShownName);
        };

        this.sorteoInterval = setInterval(() => {
            const elapsed = Date.now() - startTime;

            if (elapsed < this.duration) {
                const randomName = this.currentNames[this.secureInt(this.currentNames.length)];

                // Guardamos el último nombre que se muestra
                this.lastShownName = randomName;

                display.innerHTML = `<div class="nombres-rodando">${escapeHTML(this.displayLabel(randomName.name))}</div>`;
            } else {
                finish();
            }

        }, 100);

        this.stopCurrentAnimation = finish;
        this.cancelCurrentAnimation = () => {
            clearInterval(this.sorteoInterval);
            this.sorteoInterval = null;
        };
    }

    // Función para ejecutar la animación Ruleta de la Fortuna (estilo "spin the wheel"):
    // se muestra la rueda y el sorteo ocurre al hacer clic sobre ella.
    runRuletaAnimation() {
        const display = document.getElementById('sorteoDisplay');
        const progressFill = document.getElementById('progressFill');
        const stopBtn = document.getElementById('stopSorteoBtn');

        // En la ruleta no hay barra de progreso y "Detener" solo se muestra mientras gira
        progressFill.style.width = '0%';
        document.getElementById('progressBar').classList.add('hidden');
        stopBtn.classList.add('hidden');

        // Medidas del dibujo (los canvas se escalan para verse nítidos en cualquier pantalla)
        const R = 300;                  // radio de la rueda
        const CX = 10 + R;              // centro (deja sitio a la flecha de la derecha)
        const CY = 10 + R;
        const W = 2 * R + 60;           // ancho del escenario
        const H = 2 * R + 20;           // alto del escenario
        const HOLE = 62;                // radio del círculo central
        const D = 2 * R + 4;            // lado de la imagen de la rueda
        const WHEEL_SCALE = 2;          // la rueda se dibuja al doble de tamaño para que gire nítida
        const TWO_PI = 2 * Math.PI;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        // Tres capas apiladas: fondo (sombra), rueda (la única que gira) y frente (círculo central y flecha).
        // Todo se dibuja UNA sola vez; mientras gira, el navegador solo rota la imagen de la rueda.
        display.innerHTML = `
        <div class="ruleta-container">
            <div class="ruleta-wrap">
                <div class="ruleta-stage">
                    <canvas class="ruleta-capa ruleta-fondo"></canvas>
                    <canvas class="ruleta-capa ruleta-rueda" id="fortuneWheel" tabindex="0" role="button" aria-label="Rueda del sorteo: toque para girar"></canvas>
                    <canvas class="ruleta-capa ruleta-frente"></canvas>
                </div>
                <div class="ruleta-hint" id="ruletaHint">Toque para girar la rueda</div>
                <button type="button" class="ruleta-sonido" id="ruletaSonido"></button>
                <div class="ruleta-sonido-ayuda" id="ruletaSonidoAyuda" hidden>El navegador bloqueó el sonido. Toca el altavoz para activarlo.</div>
            </div>
        </div>
    `;

        const canvas = document.getElementById('fortuneWheel');   // la rueda (también es lo que se toca para girar)
        const [backCanvas, , frontCanvas] = display.querySelectorAll('.ruleta-capa');
        const hint = document.getElementById('ruletaHint');

        // Botón para silenciar o activar el sonido de la rueda
        const soundBtn = document.getElementById('ruletaSonido');
        const soundHelp = document.getElementById('ruletaSonidoAyuda');
        const paintSound = () => {
            const on = this.soundEnabled;
            soundBtn.classList.toggle('silenciado', !on);
            soundBtn.setAttribute('aria-pressed', String(!on));
            soundBtn.setAttribute('aria-label', on ? 'Silenciar el sonido de la rueda' : 'Activar el sonido de la rueda');
            soundBtn.title = on ? 'Silenciar sonido' : 'Activar sonido';
            soundBtn.innerHTML = `<i class="fa-solid ${on ? 'fa-volume-high' : 'fa-volume-xmark'}"></i>`;
        };
        paintSound();
        soundBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.setSoundEnabled(!this.soundEnabled);
            soundHelp.hidden = true;
            if (this.soundEnabled) this.unlockAudio(true);   // se prepara dentro de este clic y suena un tic de prueba
            paintSound();
        });

        // Participantes que se ven en la rueda (hasta 40; si hay más, se toma una muestra al azar)
        const MAX_SEGMENTS = 40;
        const numToShow = Math.min(MAX_SEGMENTS, this.participants.length);

        if (numToShow === 0) {
            this.finishSorteo(null);
            return;
        }

        // Tamaño de cada capa: la rueda ocupa su parte del escenario y está centrada en (CX, CY)
        const setupLayer = (el, width, height, scale) => {
            el.width = Math.round(width * scale);
            el.height = Math.round(height * scale);
            const layerCtx = el.getContext('2d');
            layerCtx.setTransform(scale, 0, 0, scale, 0, 0);
            return layerCtx;
        };

        const backCtx = setupLayer(backCanvas, W, H, dpr);
        const frontCtx = setupLayer(frontCanvas, W, H, dpr);
        const ctx = setupLayer(canvas, D, D, WHEEL_SCALE);

        canvas.style.left = `${((CX - D / 2) / W) * 100}%`;
        canvas.style.top = `${((CY - D / 2) / H) * 100}%`;
        canvas.style.width = `${(D / W) * 100}%`;
        canvas.style.height = `${(D / H) * 100}%`;

        const selected = this.secureSample(this.participants, numToShow);
        const arcSize = TWO_PI / numToShow;

        // Colores de los segmentos y del texto
        const palette = [
            { bg: '#26a62f', text: '#000000' },
            { bg: '#e57a17', text: '#000000' },
            { bg: '#d92323', text: '#ffffff' },
            { bg: '#4a9fd5', text: '#000000' },
            { bg: '#fafafa', text: '#000000' },
            { bg: '#ece445', text: '#000000' },
            { bg: '#58408a', text: '#ffffff' }
        ];
        const slices = selected.map((_, i) => palette[i % palette.length]);
        // El último segmento no debe repetir el color del primero
        if (numToShow > 1 && slices[numToShow - 1] === slices[0]) {
            slices[numToShow - 1] = palette[numToShow % palette.length];
        }

        // Texto de cada segmento: el nombre (sin el código), recortado si no cabe
        const textRadius = R - 16;
        const maxTextWidth = textRadius - HOLE - 10;
        const fontSize = Math.max(11, Math.min(26, Math.floor(arcSize * (R * 0.7) * 0.55)));

        ctx.font = `${fontSize}px Arial, sans-serif`;
        const labels = selected.map(p => {
            const parts = p.name.split('\t');
            let text = (parts[1] ? parts[1] : p.name).trim();
            if (ctx.measureText(text).width > maxTextWidth) {
                while (text.length > 1 && ctx.measureText(text + '…').width > maxTextWidth) {
                    text = text.slice(0, -1);
                }
                text = text.trimEnd() + '…';
            }
            return text;
        });

        // Fondo: sombra suave detrás de la rueda
        backCtx.shadowColor = 'rgba(0, 0, 0, 0.3)';
        backCtx.shadowBlur = 16;
        backCtx.fillStyle = '#ffffff';
        backCtx.beginPath();
        backCtx.arc(CX, CY, R, 0, TWO_PI);
        backCtx.fill();

        // Frente: círculo central y flecha a la derecha (apunta al centro de la rueda)
        frontCtx.save();
        frontCtx.shadowColor = 'rgba(0, 0, 0, 0.2)';
        frontCtx.shadowBlur = 8;
        frontCtx.beginPath();
        frontCtx.arc(CX, CY, HOLE, 0, TWO_PI);
        frontCtx.fillStyle = '#ffffff';
        frontCtx.fill();
        frontCtx.strokeStyle = '#d9d9d9';
        frontCtx.lineWidth = 2;
        frontCtx.stroke();
        frontCtx.restore();

        frontCtx.save();
        frontCtx.shadowColor = 'rgba(0, 0, 0, 0.35)';
        frontCtx.shadowBlur = 6;
        frontCtx.beginPath();
        frontCtx.moveTo(CX + R - 16, CY);
        frontCtx.lineTo(CX + R + 40, CY - 24);
        frontCtx.lineTo(CX + R + 40, CY + 24);
        frontCtx.closePath();
        frontCtx.fillStyle = '#4a9fd5';
        frontCtx.fill();
        frontCtx.restore();

        // La rueda (segmentos y nombres). Con "highlight" se atenúan los segmentos que no ganaron.
        const drawWheel = (highlight = -1) => {
            ctx.setTransform(WHEEL_SCALE, 0, 0, WHEEL_SCALE, 0, 0);
            ctx.clearRect(0, 0, D, D);

            ctx.save();
            ctx.translate(D / 2, D / 2);
            ctx.font = `${fontSize}px Arial, sans-serif`;
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';

            for (let i = 0; i < numToShow; i++) {
                const start = i * arcSize;

                ctx.beginPath();
                ctx.moveTo(0, 0);
                ctx.arc(0, 0, R, start, start + arcSize);
                ctx.closePath();
                ctx.fillStyle = slices[i].bg;
                ctx.fill();
                ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
                ctx.lineWidth = 1;
                ctx.stroke();

                // Texto en dirección al centro
                ctx.save();
                ctx.rotate(start + arcSize / 2);
                ctx.fillStyle = slices[i].text;
                ctx.fillText(labels[i], textRadius, 0);
                ctx.restore();

                // Al terminar se atenúan los segmentos que no ganaron
                if (highlight >= 0 && i !== highlight) {
                    ctx.beginPath();
                    ctx.moveTo(0, 0);
                    ctx.arc(0, 0, R, start, start + arcSize);
                    ctx.closePath();
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
                    ctx.fill();
                }
            }

            ctx.restore();
        };

        drawWheel();

        let rotation = 0;
        let rafId = null;
        let resultTimer = null;
        let startTime = null;
        let spinning = false;
        let finished = false;
        let lastSegment = 0;            // segmento que estaba bajo la flecha en el cuadro anterior
        let blockedTicks = 0;           // tics que no pudieron sonar porque el navegador bloqueó el audio
        let lastTickTime = -1000;       // para no sonar más de ~35 veces por segundo
        let previousRotation = 0;

        // Girar = cambiar la rotación de la capa de la rueda (lo hace el navegador, sin volver a dibujar)
        const setRotation = (radians) => {
            rotation = radians;
            canvas.style.transform = `rotate(${radians}rad)`;
        };

        // Vueltas totales: más tiempo configurado = más vueltas, para que la velocidad se mantenga agradable
        const duration = this.duration;
        const baseTurns = Math.min(8, Math.max(2, (duration / 1000) * 0.9));
        const totalRotation = (baseTurns + this.secureRandom() * 2) * TWO_PI;

        // Perfil de movimiento: arranque suave (primer 15 %) y frenada gradual hasta detenerse.
        // Se define la VELOCIDAD y la posición es su suma acumulada, así el giro no tiene tirones ni va demasiado rápido.
        const buildEasing = () => {
            const STEPS = 600;
            const speed = (t) => {
                const x = Math.min(t / 0.15, 1);
                return x * x * (3 - 2 * x) * Math.pow(1 - t, 1.8);
            };

            const cumulative = [0];
            for (let i = 0; i < STEPS; i++) {
                cumulative.push(cumulative[i] + (speed(i / STEPS) + speed((i + 1) / STEPS)) / 2);
            }
            const total = cumulative[STEPS];

            // Devuelve qué fracción (0 a 1) del giro total se ha recorrido en el instante t (0 a 1)
            return (t) => {
                const position = Math.min(Math.max(t, 0), 1) * STEPS;
                const i = Math.min(Math.floor(position), STEPS - 1);
                return (cumulative[i] + (cumulative[i + 1] - cumulative[i]) * (position - i)) / total;
            };
        };
        const easing = buildEasing();

        // Termina la rueda una sola vez (por tiempo o por el botón Detener).
        // El ganador es el segmento que queda bajo la flecha, que está a la DERECHA (ángulo 0).
        const finish = () => {
            if (finished) return;
            finished = true;
            this.waitingForClick = false;
            if (rafId) cancelAnimationFrame(rafId);
            canvas.removeEventListener('click', startSpin);
            canvas.removeEventListener('keydown', onKey);

            const angleUnderPointer = ((-rotation % TWO_PI) + TWO_PI) % TWO_PI;
            const winnerIndex = Math.min(numToShow - 1, Math.floor(angleUnderPointer / arcSize));
            const winner = selected[winnerIndex];

            this.stopCurrentAnimation = null;
            stopBtn.classList.add('hidden');

            // Dejar ver dónde cayó la rueda un momento antes de mostrar al ganador
            drawWheel(winnerIndex);
            this.cancelCurrentAnimation = () => clearTimeout(resultTimer);
            resultTimer = setTimeout(() => {
                this.cancelCurrentAnimation = null;
                this.finishSorteo(winner);
            }, 1300);
        };

        const animate = (timestamp) => {
            if (finished) return;
            if (!startTime) startTime = timestamp;
            const progress = Math.min((timestamp - startTime) / duration, 1);
            setRotation(totalRotation * easing(progress));

            // Tic cuando un segmento nuevo pasa bajo la flecha. Va más suave al girar rápido y más claro al frenar.
            const underArrow = ((-rotation % TWO_PI) + TWO_PI) % TWO_PI;
            const segment = Math.floor(underArrow / arcSize);
            if (segment !== lastSegment) {
                lastSegment = segment;
                if (timestamp - lastTickTime >= 28) {
                    lastTickTime = timestamp;
                    const speed = rotation - previousRotation;
                    const sono = this.playTick(Math.max(0.6, Math.min(1, 1.15 - speed * 6)));

                    // Si el navegador tiene el audio bloqueado se muestra un aviso para activarlo
                    if (sono === false) {
                        blockedTicks++;
                        if (blockedTicks === 6) soundHelp.hidden = false;
                    } else if (sono === true && blockedTicks > 0) {
                        blockedTicks = 0;
                        soundHelp.hidden = true;
                    }
                }
            }
            previousRotation = rotation;

            if (progress < 1) {
                rafId = requestAnimationFrame(animate);
            } else {
                finish();
            }
        };

        // La rueda gira cuando se hace clic (o Enter/Espacio) sobre ella
        const startSpin = () => {
            if (spinning || finished) return;
            spinning = true;
            this.waitingForClick = false;
            this.unlockAudio(true);   // prepara el audio dentro del clic (los navegadores lo exigen) y suena un tic de arranque
            hint.style.display = 'none';
            canvas.style.cursor = 'default';
            stopBtn.classList.remove('hidden');
            this.stopCurrentAnimation = finish;
            rafId = requestAnimationFrame(animate);
        };

        const onKey = (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                startSpin();
            }
        };

        // Mientras espera el clic no hay nada que "detener"; al salir de la pantalla se cancela
        this.stopCurrentAnimation = null;
        this.waitingForClick = true;
        this.cancelCurrentAnimation = () => {
            finished = true;
            this.waitingForClick = false;
            if (rafId) cancelAnimationFrame(rafId);
        };

        // El audio se prepara desde que se toca la rueda (antes de soltar), para que ya esté listo al girar
        canvas.addEventListener('pointerdown', () => this.unlockAudio(false));
        canvas.addEventListener('click', startSpin);
        canvas.addEventListener('keydown', onKey);
    }

    // Finalizar sorteo (UN ganador; los suplentes se sortean al salir el último ganador)
    finishSorteo(winnerFromWheel) {
        clearInterval(this.sorteoInterval);
        this.sorteoInterval = null;
        this.stopCurrentAnimation = null;
        this.cancelCurrentAnimation = null;
        this.isRunning = false;

        const alreadySelectedIds = new Set([
            ...this.winners.map(w => w.id),
            ...this.alternates.map(a => a.id)
        ]);

        const available = this.participants.filter(p => !alreadySelectedIds.has(p.id));

        if (available.length === 0) {
            const displayEmpty = document.getElementById('sorteoDisplay');
            displayEmpty.innerHTML = `<div class="ganador">No hay participantes disponibles</div>`;
            document.getElementById('stopSorteoBtn').classList.add('hidden');
            document.getElementById('progressBar').classList.add('hidden');
            document.getElementById('addGanador').classList.remove('hidden');
            return;
        }

        // Usar el ganador que vino de la animación; si no vino o ya no está disponible, elegir uno al azar
        let winner = winnerFromWheel ? available.find(p => p.id === winnerFromWheel.id) : null;
        if (!winner) {
            winner = available[this.secureInt(available.length)];
        }

        // Añadir ganador si no está ya en la lista
        if (!this.winners.some(w => w.id === winner.id)) {
            this.winners.push(winner);
        }

        // Quitar al ganador de la lista de participantes
        this.participants = this.participants.filter(p => p.id !== winner.id);

        // Incrementar índice
        this.currentWinnerIndex++;

        // Si ya salió el último ganador, sortear los suplentes al azar
        if (this.currentWinnerIndex >= this.totalWinners) {
            this.assignAlternates();
        }

        // En la ruleta la rueda se queda a la vista y el ganador sale como una animación encima;
        // con las otras animaciones el ganador reemplaza lo que hay en pantalla
        const esRuleta = document.getElementById('animationType').value === 'ruleta';
        this.waitingForClick = false;

        if (esRuleta) {
            this.showRuletaWinner(winner);
        } else {
            const display = document.getElementById('sorteoDisplay');
            display.innerHTML = `<div class="ganador">${escapeHTML(this.displayLabel(winner.name))}</div>`;
        }

        document.getElementById('stopSorteoBtn').classList.add('hidden');
        document.getElementById('progressBar').classList.add('hidden');

        // Mostrar resultados parciales
        this.resultsTimeout = setTimeout(() => {
            this.showResults();
            this.queueConfetti();
            this.registrarHistorial();

            // ¿Hay más ganadores pendientes?
            if (this.currentWinnerIndex < this.totalWinners) {
                // Ocultar añadir ganador
                document.getElementById('addGanador').classList.add('hidden');

                if (esRuleta) {
                    // La rueda se vuelve a armar sola (sin el ganador), lista para el siguiente clic
                    this.continuarSorteo();
                } else {
                    // Mostrar botón "Próximo participante"
                    document.getElementById('proxParticipant').classList.remove('hidden');
                }

            } else {
                // Ya terminamos todos los ganadores
                document.getElementById('newSorteoBtn').classList.remove('hidden');
                document.getElementById('exportResults').classList.remove('hidden');
                document.getElementById('addGanador').classList.remove('hidden');

                if (esRuleta) {
                    this.showRuletaNote('Sorteo completo. Pulsa «Añadir ganador» para volver a girar la rueda.');
                }
            }
        }, esRuleta ? 2600 : 2000);
    }

    // Animación del ganador sobre la rueda (la rueda se queda a la vista)
    showRuletaWinner(winner) {
        const wrap = document.querySelector('#sorteoDisplay .ruleta-wrap');
        if (!wrap) return;

        const previous = wrap.querySelector('.ruleta-ganador');
        if (previous) previous.remove();

        const position = this.winners.findIndex(w => w.id === winner.id) + 1;

        const card = document.createElement('div');
        card.className = 'ruleta-ganador';
        card.setAttribute('role', 'status');
        card.innerHTML = `
            <div class="ruleta-ganador-icono">🏆</div>
            <div class="ruleta-ganador-etiqueta">¡Ganador${position > 0 ? ' #' + position : ''}!</div>
            <div class="ruleta-ganador-nombre">${escapeHTML(this.displayLabel(winner.name))}</div>
        `;
        wrap.appendChild(card);
    }

    // Quita la tarjeta del ganador y deja una nota debajo de la rueda (cuando ya no quedan sorteos pendientes)
    showRuletaNote(text) {
        const card = document.querySelector('#sorteoDisplay .ruleta-ganador');
        if (card) card.remove();

        const container = document.querySelector('#sorteoDisplay .ruleta-container');
        if (!container) return;

        const note = document.createElement('p');
        note.className = 'ruleta-nota';
        note.textContent = text;
        container.appendChild(note);
    }

    // Función para detener el sorteo manualmente.
    // Funciona con las 3 animaciones y el ganador coincide con lo que se ve en pantalla.
    stopSorteo() {
        if (!this.isRunning || typeof this.stopCurrentAnimation !== 'function') return;

        document.getElementById('addGanador').classList.add('hidden');

        const stop = this.stopCurrentAnimation;
        this.stopCurrentAnimation = null;
        stop();
    }

    // Mostrar resultados actualizados
    showResults() {
        const resultsList = document.getElementById('resultadosList');
        let html = '';

        // Mostrar todos los ganadores hasta ahora
        this.winners.forEach((winner, index) => {
            const prize = this.prizes[index] ? `<div class="premio-tag">${escapeHTML(this.prizes[index])}</div>` : "";
            html += `
        <div class="resultado-item resultado-clickable fade-in" data-type="winner" data-index="${index}" tabindex="0" role="button" title="Ver datos / reemplazar">
            <div>
                <strong>${escapeHTML(this.displayLabel(winner.name))}</strong>
                <div style="color: var(--text-muted); font-size: 0.9rem;">Ganador #${index + 1}</div>
            </div>
            <div class="resultado-right">
                ${prize}
                <i class="fa-solid fa-chevron-right resultado-chevron"></i>
            </div>
        </div>
    `;
        });

        // Mostrar suplentes
        this.alternates.forEach((alternate, index) => {
            html += `
                <div class="resultado-item resultado-suplente resultado-clickable fade-in" data-type="alternate" data-index="${index}" tabindex="0" role="button" title="Ver datos / reemplazar">
                    <div>
                        <strong>${escapeHTML(this.displayLabel(alternate.name))}</strong>
                        <div style="color: var(--text-muted); font-size: 0.9rem;">${this.alternateLabel(alternate, index)}</div>
                    </div>
                    <div class="resultado-right">
                        <div class="premio-tag suplente">Suplente</div>
                        <i class="fa-solid fa-chevron-right resultado-chevron"></i>
                    </div>
                </div>
            `;
        });

        resultsList.innerHTML = html;
        document.getElementById('resultados').classList.remove('hidden');
    }

    // ===== Registro del sorteo (historial) =====
    // Arma el registro con el estado actual del sorteo
    buildHistoryRecord() {
        const persona = (p) => {
            const { nombre, codigo } = this.splitParticipantName(p.name);
            return { nombre: nombre || codigo, codigo: nombre ? codigo : '' };
        };

        return {
            id: this.sorteoId,
            fecha: this.sorteoStartedAt,
            actualizado: new Date().toISOString(),
            titulo: this.sorteoTitle,
            animacion: this.animationType,
            totalParticipantes: this.originalParticipantsCount,
            duplicadosQuitados: this.duplicatesRemoved,
            filtrarDuplicados: !!this.filterDuplicates,
            suplentesActivados: !!this.alternatesEnabled,
            ganadoresPrevistos: this.totalWinners,
            completo: !this.isRunning && this.winners.length >= this.totalWinners,
            ganadores: this.winners.map((w, i) => ({
                posicion: i + 1,
                ...persona(w),
                premio: this.prizes[i] || ''
            })),
            suplentes: this.alternates.map(a => {
                const respalda = this.alternateFor.get(a.id);
                return { ...persona(a), respaldaA: respalda !== undefined ? respalda + 1 : null };
            }),
            reemplazos: this.replaced.map(r => ({
                fecha: r.fecha,
                tipo: r.tipo,
                posicion: r.tipo === 'suplente' && r.respaldaA !== undefined ? r.respaldaA + 1 : r.posicion,
                anterior: persona(r.original),
                nuevo: persona(r.reemplazo),
                motivo: r.motivo || '',
                via: r.via
            }))
        };
    }

    // Guarda (o actualiza) el registro de este sorteo en el historial
    registrarHistorial() {
        if (!window.historial || !this.sorteoId || this.winners.length === 0) return;

        const id = this.sorteoId;
        const record = this.buildHistoryRecord();

        // La lista completa de participantes se guarda una sola vez por sorteo
        let lista = null;
        if (!this.historyListSaved) {
            lista = this.allParticipants.map(p => p.name);
            this.historyListSaved = true;
        }

        window.historial.guardar(record, lista).then(guardado => {
            if (!guardado && this.sorteoId === id && lista) this.historyListSaved = false;
        });
    }

    // ===== Sonido de la ruleta =====
    // Devuelve el contexto de audio (se crea la primera vez, dentro de un clic del usuario, como exigen los navegadores)
    getAudioContext() {
        if (!this.soundEnabled) return null;

        if (!this.audioContext) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return null;
            try {
                this.audioContext = new AudioCtx();
            } catch (e) {
                return null;
            }
        }

        // 'suspended' (bloqueado por el navegador) o 'interrupted' (Safari): se intenta reactivar
        if (this.audioContext.state !== 'running') {
            const reanudar = this.audioContext.resume();
            if (reanudar && reanudar.catch) reanudar.catch(() => {});
        }

        return this.audioContext;
    }

    // Prepara el audio DENTRO de un clic (los navegadores lo exigen). Con withTick, suena un tic de confirmación
    // apenas el navegador deja sonar (así sabes que el sonido está funcionando).
    unlockAudio(withTick = false) {
        const audio = this.getAudioContext();
        if (!audio) return;

        const confirmar = () => {
            if (withTick) this.playTick(0.9);
        };

        if (audio.state === 'running') {
            confirmar();
            return;
        }

        const reanudar = audio.resume();
        if (reanudar && reanudar.then) reanudar.then(confirmar).catch(() => {});
    }

    // Ruido corto (se crea una sola vez) para el chasquido del tic
    getNoiseBuffer(audio) {
        if (!this.noiseBuffer || this.noiseRate !== audio.sampleRate) {
            const length = Math.floor(audio.sampleRate * 0.05);
            const buffer = audio.createBuffer(1, length, audio.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
            this.noiseBuffer = buffer;
            this.noiseRate = audio.sampleRate;
        }
        return this.noiseBuffer;
    }

    // Un "tic" sintetizado (no necesita archivos de audio): un "tok" de madera que baja de tono
    // más un chasquido de ruido filtrado, bien audible en parlantes de laptop y celular. strength: 0 a 1.
    // Devuelve true si sonó, false si el navegador tiene el audio bloqueado, null si no hay audio disponible.
    playTick(strength = 1) {
        const audio = this.getAudioContext();
        if (!audio) return null;

        // Si el audio todavía no arrancó, NO se programa nada: un tic programado "en el pasado" nunca suena
        if (audio.state !== 'running') {
            this.audioBlocked = true;
            return false;
        }
        this.audioBlocked = false;

        try {
            const start = audio.currentTime + 0.005;

            // "Tok": seno que baja de ~1900 Hz a ~750 Hz
            const osc = audio.createOscillator();
            const oscGain = audio.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(1800 + Math.random() * 300, start);
            osc.frequency.exponentialRampToValueAtTime(750, start + 0.05);
            oscGain.gain.setValueAtTime(0.0001, start);
            oscGain.gain.exponentialRampToValueAtTime(0.6 * strength, start + 0.002);
            oscGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
            osc.connect(oscGain);
            oscGain.connect(audio.destination);
            osc.start(start);
            osc.stop(start + 0.1);

            // Chasquido: ráfaga de ruido en frecuencias medias-altas
            const noise = audio.createBufferSource();
            const filter = audio.createBiquadFilter();
            const noiseGain = audio.createGain();
            noise.buffer = this.getNoiseBuffer(audio);
            filter.type = 'bandpass';
            filter.frequency.value = 3200;
            filter.Q.value = 0.9;
            noiseGain.gain.setValueAtTime(0.0001, start);
            noiseGain.gain.exponentialRampToValueAtTime(0.5 * strength, start + 0.001);
            noiseGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.035);
            noise.connect(filter);
            filter.connect(noiseGain);
            noiseGain.connect(audio.destination);
            noise.start(start);
            noise.stop(start + 0.05);

            return true;
        } catch (e) {
            // si el navegador no puede reproducirlo, el sorteo sigue igual
            return null;
        }
    }

    // Activar o silenciar el sonido (se recuerda para la próxima vez)
    setSoundEnabled(enabled) {
        this.soundEnabled = enabled;
        try {
            localStorage.setItem('sorteoSonido', enabled ? 'on' : 'off');
        } catch (e) {
            // sin almacenamiento: solo vale para esta sesión
        }
    }

    // ===== Confeti al ver los resultados =====
    // Deja el confeti "en espera": se lanza una sola vez, en cuanto el área de resultados se vea en pantalla
    queueConfetti() {
        this.confettiPending = true;
        this.checkConfetti();
    }

    // ¿Se está viendo el área de resultados?
    isResultsInView() {
        const el = document.getElementById('resultados');
        if (!el || el.classList.contains('hidden')) return false;

        const rect = el.getBoundingClientRect();
        const viewHeight = window.innerHeight || document.documentElement.clientHeight;
        return rect.top < viewHeight * 0.8 && rect.bottom > 0;
    }

    checkConfetti() {
        if (this.confettiPending && this.isResultsInView()) {
            this.confettiPending = false;
            this.launchConfetti();
        }
    }

    launchConfetti() {
        // Respetar a quien tiene desactivadas las animaciones en su sistema
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

        const previous = document.querySelector('.confetti-layer');
        if (previous) previous.remove();

        const layer = document.createElement('div');
        layer.className = 'confetti-layer';

        const colors = ['#9e3ef7', '#10b981', '#f59e0b', '#ef4444', '#3b82f6', '#ec4899', '#facc15'];
        const rnd = Math.random; // solo decoración: no interviene en el sorteo

        for (let i = 0; i < 140; i++) {
            const size = 6 + rnd() * 8;
            const piece = document.createElement('span');
            piece.className = 'confetti-piece';
            piece.style.left = `${rnd() * 100}%`;
            piece.style.width = `${size}px`;
            piece.style.height = `${size * (0.4 + rnd() * 0.8)}px`;
            piece.style.background = colors[Math.floor(rnd() * colors.length)];
            piece.style.animationDuration = `${2.6 + rnd() * 2.2}s`;
            piece.style.animationDelay = `${rnd() * 0.9}s`;
            piece.style.setProperty('--drift', `${(rnd() - 0.5) * 180}px`);
            piece.style.setProperty('--spin', `${360 + rnd() * 720}deg`);
            layer.appendChild(piece);
        }

        document.body.appendChild(layer);
        setTimeout(() => layer.remove(), 5500);
    }

    // Clic en un ganador o suplente de la lista de resultados
    handleResultClick(e) {
        const item = e.target.closest('.resultado-clickable');
        if (!item) return;
        this.openDetalle(item.dataset.type, parseInt(item.dataset.index, 10));
    }

    // Separa "codigo<TAB>nombre" en sus dos partes
    splitParticipantName(fullName) {
        const parts = String(fullName).split('\t');
        if (parts.length > 1) {
            return { codigo: parts[0].trim(), nombre: parts.slice(1).join(' ').trim() };
        }
        return { codigo: '', nombre: parts[0].trim() };
    }

    // Texto que se muestra en pantalla: solo el nombre.
    // La cédula/código únicamente se ve al hacer clic en un ganador o suplente.
    displayLabel(fullName) {
        const { nombre, codigo } = this.splitParticipantName(fullName);
        return nombre || codigo;
    }

    // ¿Hay un sorteo en marcha que impida reemplazar? (la rueda esperando el clic no cuenta)
    isBusy() {
        return this.isRunning && !this.waitingForClick;
    }

    // Abrir la ventana con los datos de un ganador o suplente
    openDetalle(type, index) {
        const list = type === 'winner' ? this.winners : this.alternates;
        const person = list[index];
        if (!person) return;

        this.selectedItem = { type, index };

        const { nombre, codigo } = this.splitParticipantName(person.name);

        document.getElementById('detalleNombre').textContent = nombre || codigo;

        const codigoEl = document.getElementById('detalleCodigo');
        codigoEl.textContent = codigo && nombre ? `Cédula/Código: ${codigo}` : '';
        codigoEl.style.display = codigo && nombre ? 'block' : 'none';

        const extras = [type === 'winner' ? `Ganador #${index + 1}` : this.alternateLabel(person, index)];
        if (type === 'winner' && this.prizes[index]) {
            extras.push(`Premio: ${this.prizes[index]}`);
        }
        const info = this.replaced.find(r => r.reemplazo.id === person.id);
        if (info) {
            const anterior = this.splitParticipantName(info.original.name);
            extras.push(`Reemplazó a: ${anterior.nombre || anterior.codigo}` + (info.motivo ? ` (Motivo: ${info.motivo})` : ''));
        }
        document.getElementById('detalleExtra').innerHTML = extras.map(t => `<div>${escapeHTML(t)}</div>`).join('');

        // Mientras corre un sorteo no se puede reemplazar a nadie
        document.getElementById('detalleReemplazar').style.display = this.isBusy() ? 'none' : 'flex';

        document.getElementById('detalleModal').classList.add('show');
    }

    // Cerrar las ventanas de datos y de reemplazo
    closeReplaceModals() {
        const detalle = document.getElementById('detalleModal');
        const reemplazar = document.getElementById('reemplazarModal');
        if (detalle) detalle.classList.remove('show');
        if (reemplazar) reemplazar.classList.remove('show');
        this.selectedItem = null;
    }

    // Cómo se cubrirá el puesto: 'promote' (sube el suplente de ese ganador), 'draw' (se sortea otro) o 'none' (no hay nadie)
    getReplacementPlan(type, index) {
        if (type === 'winner' && this.findBackup(index)) return 'promote';

        // Debe quedar alguien más de los que aún faltan por sacar
        const pendingWinners = Math.max(0, this.totalWinners - this.winners.length);
        const pendingAlternates = this.pendingAlternateSlots();

        return this.participants.length >= 1 + pendingWinners + pendingAlternates ? 'draw' : 'none';
    }

    // Pasar de la ventana de datos a la de confirmación
    askReplace() {
        if (!this.selectedItem || this.isBusy()) return;

        const { type, index } = this.selectedItem;
        const person = (type === 'winner' ? this.winners : this.alternates)[index];
        if (!person) return;

        const { nombre, codigo } = this.splitParticipantName(person.name);
        const etiqueta = nombre && codigo ? `${nombre} (${codigo})` : (nombre || codigo);

        document.getElementById('reemplazarTexto').innerHTML =
            `¿Quieres eliminar a <strong>${escapeHTML(etiqueta)}</strong> de la lista de ${type === 'winner' ? 'ganadores' : 'suplentes'}?`;

        const plan = this.getReplacementPlan(type, index);
        const nota = document.getElementById('reemplazarNota');
        const boton = document.getElementById('reemplazarConfirmar');

        nota.className = 'reemplazar-nota';
        boton.disabled = false;

        if (plan === 'promote') {
            const suplente = this.splitParticipantName(this.findBackup(index).name);
            nota.textContent = `Lo reemplazará su suplente: ${suplente.nombre || suplente.codigo}.`;
        } else if (plan === 'draw') {
            nota.textContent = type === 'winner'
                ? 'Se sorteará un nuevo ganador entre los participantes restantes.'
                : 'Se sorteará un nuevo suplente entre los participantes restantes.';
        } else {
            nota.textContent = 'No quedan participantes disponibles para reemplazarlo.';
            nota.className = 'reemplazar-nota error';
            boton.disabled = true;
        }

        document.getElementById('reemplazarMotivo').value = '';
        document.getElementById('detalleModal').classList.remove('show');
        document.getElementById('reemplazarModal').classList.add('show');
    }

    // Eliminar al ganador o suplente y cubrir su puesto
    confirmReplace() {
        if (!this.selectedItem || this.isBusy()) return;

        const { type, index } = this.selectedItem;
        const list = type === 'winner' ? this.winners : this.alternates;
        const original = list[index];

        if (!original) {
            this.closeReplaceModals();
            return;
        }

        const plan = this.getReplacementPlan(type, index);
        if (plan === 'none') {
            alert('No quedan participantes disponibles para reemplazarlo.');
            return;
        }

        const motivo = document.getElementById('reemplazarMotivo').value.trim();

        // Si se reemplaza a un suplente: a qué ganador respaldaba
        const respaldaA = type === 'alternate' ? this.alternateFor.get(original.id) : undefined;

        let reemplazo;
        if (plan === 'promote') {
            // Sube el suplente de este ganador
            reemplazo = this.findBackup(index);
            this.alternates = this.alternates.filter(a => a.id !== reemplazo.id);
            this.alternateFor.delete(reemplazo.id);
            this.backupsUsed.add(index);
        } else {
            // Se sortea otro participante entre los que quedan
            reemplazo = this.participants[this.secureInt(this.participants.length)];
            this.participants = this.participants.filter(p => p.id !== reemplazo.id);

            // Si se reemplaza a un suplente, el nuevo respalda al mismo ganador
            if (type === 'alternate') {
                const paraGanador = this.alternateFor.get(original.id);
                this.alternateFor.delete(original.id);
                if (paraGanador !== undefined) this.alternateFor.set(reemplazo.id, paraGanador);
            }
        }

        // El nuevo ocupa el mismo puesto (y el mismo premio, si es ganador)
        list[index] = reemplazo;

        this.replaced.push({
            fecha: new Date().toISOString(),
            tipo: type === 'winner' ? 'ganador' : 'suplente',
            posicion: index + 1,
            respaldaA,
            original,
            reemplazo,
            motivo,
            via: plan
        });

        this.closeReplaceModals();
        this.showResults();
        this.registrarHistorial();

        // Si la rueda estaba lista para girar, se vuelve a armar con los participantes actualizados
        if (this.waitingForClick) {
            if (typeof this.cancelCurrentAnimation === 'function') this.cancelCurrentAnimation();
            this.cancelCurrentAnimation = null;
            this.waitingForClick = false;
            this.isRunning = false;
            this.continuarSorteo();
        }
    }

    // Añadir más ganadores
    addGanador() {
        // Ahora solo abre el modal
        this.showPremioNuevoModal();
    }

    // Añadir más ganadores (lógica interna)
    realAddGanador(premio = '') {
        // Participantes que hacen falta: ganadores y suplentes que aún faltan por sacar
        const winnersNeeded = this.totalWinners + 1 - this.winners.length;
        const alternatesNeeded = this.alternatesEnabled ? this.pendingAlternateSlots() + 1 : 0;

        if (this.participants.length === 0 || winnersNeeded + alternatesNeeded > this.participants.length) {
            alert('No quedan participantes disponibles');
            return;
        }

        // El premio es del nuevo ganador (el último de la lista)
        this.prizes[this.totalWinners] = premio;
        this.totalWinners++;
        if (this.alternatesEnabled) this.totalAlternates++;

        // Si hay una animación en curso, no se lanza otra: el nuevo ganador se sortea después del actual
        if (this.isRunning) return;

        document.getElementById('exportResults').classList.add('hidden');
        document.getElementById('addGanador').classList.add('hidden');
        document.getElementById('newSorteoBtn').classList.add('hidden');

        this.continuarSorteo();
    }

    // Función para reiniciar el sorteo
    resetSorteo() {
        // Guardar ganadores y suplentes del sorteo anterior
        const previousWinnersIds = new Set([
            ...this.winners.map(w => w.id),
            ...this.alternates.map(a => a.id),
            ...this.replaced.map(r => r.original.id)
        ]);

        // Filtrar participantes: eliminar ganadores y suplentes anteriores
        this.allParticipants = this.allParticipants.filter(p => !previousWinnersIds.has(p.id));
        this.participants = [...this.allParticipants];

        // El pool restante (sin ganadores ni suplentes) pasa a ser la lista completa a sortear;
        // el cuadro de texto solo muestra una vista previa
        const participantsInput = document.getElementById('participantsInput');
        this.importedParticipants = [...this.participants];
        this.usingImported = this.participants.length > 0;
        if (participantsInput && this.participants.length > 0) {
            this.renderParticipantsPreview();
        }

        // Actualizar contador de participantes
        const participantsCount = document.getElementById('participantsCount');
        if (participantsCount) {
            participantsCount.textContent = `${this.participants.length.toLocaleString()} participantes cargados`;
        }

        // Resetear estado del sorteo
        this.winners = [];
        this.alternates = [];
        this.currentWinnerIndex = 0;

        // Ocultar página de sorteo y mostrar configuración
        document.getElementById('sorteoPage').classList.remove('show');
        document.getElementById('mainPage').classList.remove('hidden');
        document.getElementById('containerHelp').classList.remove('hidden');
        document.getElementById('footerPage').classList.remove('hidden');
        document.getElementById('redes').classList.remove('hidden');

        // Dejar la pantalla del sorteo lista para el siguiente
        this.resetSorteoUI();

        // Abrir modal de configuración automáticamente
        if (this.participants.length > 0) {
            setTimeout(() => {
                this.showConfigModal();
            }, 300);
        } else {
            alert('No quedan participantes disponibles para un nuevo sorteo');
        }
    }

    // 👇 MODIFICACIÓN PRINCIPAL: Exportar con el total original de participantes
    exportResults() {
        if (this.winners.length === 0) return;

        let content = `RESULTADOS DEL SORTEO: ${this.sorteoTitle}\n`;
        content += '=' + '='.repeat(this.sorteoTitle.length + 25) + '\n\n';
        content += `Fecha: ${new Date().toLocaleString()}\n`;
        content += `Total participantes: ${this.originalParticipantsCount.toLocaleString()}\n\n`;
        //content += `Participantes restantes: ${this.participants.length.toLocaleString()}\n\n`;

        content += 'GANADORES:\n';
        content += '-----------\n';
        this.winners.forEach((winner, index) => {
            if (this.prizes[index]) {
                content += `${index + 1}. ${winner.name} - ${this.prizes[index]}\n`;
            } else {
                content += `${index + 1}. ${winner.name}\n`;
            }
        });

        if (this.alternates.length > 0) {
            content += '\nSUPLENTES:\n';
            content += '-----------\n';
            this.alternates.forEach((alternate, index) => {
                content += `${index + 1}. ${alternate.name} (${this.alternateLabel(alternate, index)})\n`;
            });
        }

        if (this.replaced.length > 0) {
            content += '\nREEMPLAZADOS:\n';
            content += '-----------\n';
            this.replaced.forEach((r, index) => {
                content += `${index + 1}. ${r.original.name} (${r.tipo === 'suplente' && r.respaldaA !== undefined ? 'suplente del ganador #' + (r.respaldaA + 1) : r.tipo + ' #' + r.posicion}) -> reemplazado por ${r.reemplazo.name}`
                    + (r.motivo ? ` - Motivo: ${r.motivo}` : '') + '\n';
            });
        }

        const blob = new Blob(['\uFEFF' + content], {
            type: 'text/plain;charset=utf-8-sig'
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `resultados_${this.sorteoTitle.replace(/[^a-z0-9áéíóúñü]/gi, '_').toLowerCase()}_${new Date().toISOString().split('T')[0]}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    // Función para compartir los resultados del sorteo
    compartir() {
        if (this.winners.length === 0) return;

        // Preparar datos para la página de anuncio
        const ganadores = this.winners.map((winner, index) => {
            const parts = winner.name.split('\t');
            return {
                codigo: parts[0] ? parts[0].trim() : '',
                nombre: parts[1] ? parts[1].trim() : winner.name,
                premio: this.prizes[index] || ''
            };
        });

        const sorteoData = {
            titulo: this.sorteoTitle,
            ganadores: ganadores,
            codigo: this.generateSorteoCode(),
            fecha: new Date().toLocaleString(),
            totalParticipantes: this.originalParticipantsCount, // 👈 Usar el total original
        };

        // Logo personalizado (si se subió uno) para la imagen de Stories
        if (this.customLogo) {
            sorteoData.logo = this.customLogo;
        }

        // Guardar en localStorage
        try {
            localStorage.setItem('sorteoResultados', JSON.stringify(sorteoData));
        } catch (error) {
            // Sin espacio suficiente: guardar sin el logo personalizado
            delete sorteoData.logo;
            localStorage.setItem('sorteoResultados', JSON.stringify(sorteoData));
            alert('No se pudo incluir el logo personalizado en la imagen (es muy pesado). Se usará el logo por defecto.');
        }

        // Redirigir a la página de anuncio
        window.open('compartirWinners.html', '_blank');
    }

    // Generar código único para el sorteo
    generateSorteoCode() {
        const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        let code = '';
        for (let i = 0; i < 7; i++) {
            code += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return code;
    }

    // Función para mostrar mensajes al usuario
    showMessage(type, message) {
        console.log(`${type}: ${message}`);
    }
}

// Funciones globales para los controles del modal
function changeValue(inputId, delta) {
    const input = document.getElementById(inputId);
    if (!input) return;

    const currentValue = parseInt(input.value) || 0;
    const min = parseInt(input.getAttribute('min')) || 0;
    const max = parseInt(input.getAttribute('max')) || 999;

    const newValue = Math.max(min, Math.min(max, currentValue + delta));
    input.value = newValue;
}

// Alternar filtro de duplicados
function toggleDuplicates() {
    const toggle = document.getElementById('duplicateToggle');
    if (!toggle) return;

    toggle.classList.toggle('active');
    if (window.app) {
        window.app.filterDuplicates = toggle.classList.contains('active');
    }
}

// Alternar la opción de suplentes (1 por ganador)
function toggleAlternates() {
    const toggle = document.getElementById('alternatesToggle');
    if (!toggle) return;

    toggle.classList.toggle('active');
    if (window.app) {
        window.app.alternatesEnabled = toggle.classList.contains('active');
    }
}

// Funciones para el modal de premios
function openPrizesModal() {
    const prizesModal = document.getElementById('prizesModal');
    if (prizesModal) {
        prizesModal.classList.add('show');
    }
}

// Cerrar modal de premios
function closePrizesModal() {
    const prizesModal = document.getElementById('prizesModal');
    if (prizesModal) {
        prizesModal.classList.remove('show');
    }
}

// Guardar premios desde el modal
function savePrizes() {
    closePrizesModal();
}

// Función para importar archivo de participantes (la lectura y los mensajes los maneja handleFileUpload)
function importarArchivo() {
    const input = document.getElementById("fileInput");
    if (input) input.click();
}

// Inicializar la aplicación
const app = new SorteoApp();
window.app = app;

// Copiar al portapapeles los teléfonos del pie de página al hacer clic
function setupCopyPhones() {
    document.querySelectorAll('.copy-msg').forEach(msg => {
        const item = msg.closest('li');
        if (!item) return;

        const match = item.textContent.match(/\d[\d\s\-().+]{6,}\d/);
        if (!match) return;

        const phone = match[0].trim();
        let timer = null;

        item.style.cursor = 'pointer';
        item.title = 'Clic para copiar';

        item.addEventListener('click', async () => {
            let copiado = false;

            try {
                await navigator.clipboard.writeText(phone);
                copiado = true;
            } catch (error) {
                // Alternativa para navegadores sin permiso del portapapeles
                const temp = document.createElement('textarea');
                temp.value = phone;
                temp.style.position = 'fixed';
                temp.style.opacity = '0';
                document.body.appendChild(temp);
                temp.select();
                try {
                    copiado = document.execCommand('copy');
                } catch (error2) {
                    copiado = false;
                }
                document.body.removeChild(temp);
            }

            msg.textContent = copiado ? '¡Copiado!' : 'No se pudo copiar';
            msg.style.display = 'inline';
            clearTimeout(timer);
            timer = setTimeout(() => { msg.style.display = 'none'; }, 1500);
        });
    });
}

setupCopyPhones();