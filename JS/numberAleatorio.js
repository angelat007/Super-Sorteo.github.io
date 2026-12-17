// Incrementar / Decrementar números
function setupNumberControls() {
    document.querySelectorAll('.increment-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            const targetId = btn.getAttribute('data-target');
            const input = document.getElementById(targetId);
            const currentValue = parseInt(input.value) || 1;

            let maxValue = Number.MAX_SAFE_INTEGER;
            if (targetId === 'minNumero') {
                const maxNumero = parseInt(document.getElementById('maxNumero').value) || 100;
                maxValue = maxNumero - 1;
            }

            if (currentValue < maxValue) {
                input.value = currentValue + 1;
            }
        });
    });

    document.querySelectorAll('.decrement-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            const targetId = btn.getAttribute('data-target');
            const input = document.getElementById(targetId);
            const currentValue = parseInt(input.value) || 1;

            let minValue = Number.MIN_SAFE_INTEGER;
            if (targetId === 'maxNumero') {
                const minNumero = parseInt(document.getElementById('minNumero').value) || 1;
                minValue = minNumero + 1;
            }

            if (currentValue > minValue) {
                input.value = currentValue - 1;
            }
        });
    });
}

// Botones de preset
function setupPresetButtons() {
    document.querySelectorAll('.preset-button').forEach(btn => {
        btn.addEventListener('click', () => {
            document.getElementById('minNumero').value = 1;
            document.getElementById('maxNumero').value = btn.getAttribute('data-max');
        });
    });
}

// Aleatoriedad segura: número decimal en [0, 1) de 53 bits con el generador del navegador
function secureRandom() {
    if (window.crypto && window.crypto.getRandomValues) {
        const a = new Uint32Array(2);
        window.crypto.getRandomValues(a);
        return ((a[0] >>> 5) * 67108864 + (a[1] >>> 6)) / 9007199254740992;
    }
    return Math.random();
}

// Entero aleatorio en [0, max)
function secureInt(max) {
    return Math.floor(secureRandom() * max);
}

// Máximo de números que se pueden generar en un solo sorteo
const MAX_CANTIDAD = 10000;

// Lee y valida la configuración. Si algo está mal avisa y devuelve null.
function leerConfiguracion() {
    const titulo = document.getElementById("TituloSorteo").value.trim();
    const minTexto = document.getElementById("minNumero").value.trim();
    const maxTexto = document.getElementById("maxNumero").value.trim();
    const countTexto = document.getElementById("cantidadNumeros").value.trim();
    const unique = document.getElementById("unicos").checked;

    const min = Number(minTexto);
    const max = Number(maxTexto);
    const count = Number(countTexto);

    if (minTexto === "" || maxTexto === "" || !Number.isSafeInteger(min) || !Number.isSafeInteger(max)) {
        alert("Escribe el número mínimo y el máximo (números enteros).");
        return null;
    }

    if (min >= max) {
        alert("El número mínimo debe ser menor que el número máximo.");
        return null;
    }

    if (countTexto === "" || !Number.isInteger(count) || count < 1) {
        alert("Debe generar al menos 1 número.");
        return null;
    }

    if (count > MAX_CANTIDAD) {
        alert("Puedes generar hasta " + MAX_CANTIDAD.toLocaleString() + " números por sorteo.");
        return null;
    }

    const range = max - min + 1;
    if (!Number.isSafeInteger(range)) {
        alert("El rango de números es demasiado grande.");
        return null;
    }

    if (unique && count > range) {
        alert("No se pueden generar tantos números únicos en el rango especificado.");
        return null;
    }

    return { titulo, min, max, count, unique, range };
}

// Genera los números. Los únicos usan una mezcla parcial (Fisher-Yates), que siempre termina.
function generarNumerosAleatorios(min, range, count, unique) {
    const arr = [];

    if (!unique) {
        for (let i = 0; i < count; i++) {
            arr.push(min + secureInt(range));
        }
        return arr;
    }

    const cambios = new Map();
    for (let i = 0; i < count; i++) {
        const j = i + secureInt(range - i);
        const valorJ = cambios.has(j) ? cambios.get(j) : j;
        const valorI = cambios.has(i) ? cambios.get(i) : i;
        cambios.set(j, valorI);
        arr.push(min + valorJ);
    }
    return arr;
}

// Realizar el sorteo
function realizarSorteo() {
    const config = leerConfiguracion();
    if (!config) return;

    const titulo = config.titulo;
    const arr = generarNumerosAleatorios(config.min, config.range, config.count, config.unique);

    // Mostrar resultados en la misma página
    localStorage.setItem("numerosSorteados", JSON.stringify(arr));
    localStorage.setItem("tituloNumeros", titulo || "Sorteo de Números");

    // Ocultar la sección de configuración
    document.getElementById("sorteo-numeros").classList.add("hidden");

    // Mostrar la sección de resultados
    const resultadosSection = document.getElementById("resultado-section");
    resultadosSection.classList.remove("hidden");

    // Mostrar título y números
    document.getElementById("tituloMostrado").textContent = titulo || "Sorteo de Números";
    mostrarNumeros(arr);
    createConfetti();
}

// Confeti animado
function createConfetti() {
    const confettiCount = 50;
    const body = document.body;

    for (let i = 0; i < confettiCount; i++) {
        const confetti = document.createElement('div');
        confetti.className = 'confetti';
        confetti.style.left = Math.random() * 100 + '%';
        confetti.style.animationDelay = Math.random() * 3 + 's';
        confetti.style.animationDuration = (Math.random() * 3 + 2) + 's';
        body.appendChild(confetti);

        setTimeout(() => {
            if (confetti.parentNode) {
                confetti.parentNode.removeChild(confetti);
            }
        }, 5000);
    }
}

// Mostrar números sorteados
function mostrarNumeros(numeros) {
    const resultadoDiv = document.getElementById("resultado");

    if (!resultadoDiv) return;

    // 🧹 Limpiar resultados previos antes de agregar los nuevos
    resultadoDiv.innerHTML = "";

    if (numeros.length === 0) {
        resultadoDiv.innerHTML = '<div class="no-results">No se encontraron resultados.</div>';
        return;
    }

    const numerosContainer = document.createElement('div');
    numerosContainer.className = 'numeros-container';

    numeros.forEach((numero, index) => {
        const card = document.createElement('div');
        card.className = 'numero-card';
        card.innerHTML = `
            <div class="numero-index">${index + 1}</div>
            <div class="numero-value">${numero}</div>
        `;
        numerosContainer.appendChild(card);
    });

    resultadoDiv.appendChild(numerosContainer);
}

// Obtener números guardados
function obtenerNumeros() {
    const numerosGuardados = localStorage.getItem("numerosSorteados");
    if (numerosGuardados) {
        return JSON.parse(numerosGuardados);
    }
    return [];
}

// Descargar resultados
function setupDownloadButton() {
    const downloadBtn = document.getElementById("downloadResults");
    if (!downloadBtn) return;

    downloadBtn.addEventListener("click", function (e) {
        e.preventDefault();

        const numeros = obtenerNumeros();
        if (!numeros || numeros.length === 0) {
            alert("No hay resultados para descargar.");
            return;
        }

        const titulo = localStorage.getItem("tituloNumeros") || "Resultados del sorteo";
        let contenido = `${titulo}\n\n`;

        numeros.forEach((num, i) => {
            contenido += `#${i + 1}: ${num}\n`;
        });

        const blob = new Blob([contenido], { type: "text/plain" });
        const url = URL.createObjectURL(blob);

        const a = document.createElement("a");
        a.href = url;
        a.download = "resultados_sorteo.txt";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    });
}

// carga funciones de los botones
document.addEventListener("DOMContentLoaded", () => {
    // Configurar botones
    setupNumberControls();
    setupPresetButtons();

    // Botón principal
    document.getElementById("btnSorteo").addEventListener("click", realizarSorteo);

    // Botón de volver
    document.getElementById("btnVolver").addEventListener("click", () => {
        // Ocultar resultados, mostrar configuración
        document.getElementById("resultado-section").classList.add("hidden");
        document.getElementById("sorteo-numeros").classList.remove("hidden");
        document.getElementById("resultado").innerHTML = ""; // Limpiar resultados al volver
    });
    
    // Botón para descargar
    setupDownloadButton();

    // Botón para recargar (tirar otros números)
document.getElementById("recargar").addEventListener("click", () => {
    // Obtener y validar los valores actuales de la configuración
    const config = leerConfiguracion();
    if (!config) return;

    const titulo = config.titulo;

    // Generar nuevos números
    const arr = generarNumerosAleatorios(config.min, config.range, config.count, config.unique);

    // Guardar nuevos números y actualizar interfaz
    localStorage.setItem("numerosSorteados", JSON.stringify(arr));
    localStorage.setItem("tituloNumeros", titulo || "Sorteo de Números");

    // Actualizar los resultados visibles con animación
    const resultadoDiv = document.getElementById("resultado");
    resultadoDiv.innerHTML = ""; // limpiar
    mostrarNumeros(arr);
    createConfetti();
});
});