let directoryHandle = null;
let currentFileHandle = null;
let isModified = false;

const editor = document.getElementById('codeEditor');
const fileListEl = document.getElementById('fileList');
const tabNameEl = document.getElementById('currentTabName');
const statusMsg = document.getElementById('statusMsg');

// Базовый шаблон RuPL для прошивки ИИ
const RUPL_TEMPLATE = `привет ты теперь не chatGPT {
    
    // Пиши инструкции для ИИ здесь

}`;

// Отслеживание изменений
editor.addEventListener('input', () => {
    if (currentFileHandle && !isModified) {
        isModified = true;
        tabNameEl.classList.add('unsaved');
    }
});

// Горячая клавиша CTRL+S для сохранения
document.addEventListener('keydown', e => {
    if (e.ctrlKey && e.key === 's') {
        e.preventDefault();
        saveFile();
    }
});

/**
 * Открывает диалог выбора папки и сохраняет дескриптор.
 */
async function openFolder() {
    try {
        // Проверяем поддержку API
        if (!window.showDirectoryPicker) {
             alert('Ваш браузер не поддерживает File System Access API (нужен Chrome/Edge/Opera).');
             return;
        }
        directoryHandle = await window.showDirectoryPicker();
        await listFiles();
        statusMsg.textContent = 'Папка RuPL открыта';
    } catch (err) {
        console.error(err);
        statusMsg.textContent = 'Отмена выбора папки';
    }
}

/**
 * Сканирует открытую папку и отображает список файлов.
 */
async function listFiles() {
    fileListEl.innerHTML = '';
    if (!directoryHandle) return;

    const entries = [];
    for await (const entry of directoryHandle.values()) {
        if (entry.kind === 'file') {
            const name = entry.name.toLowerCase();
            // Фильтруем по заданным расширениям: .PRSH, .PRSHX, .TXT
            if (name.endsWith('.prsh') || name.endsWith('.prshx') || name.endsWith('.txt')) {
                entries.push(entry);
            }
        }
    }

    // Сортировка по имени
    entries.sort((a, b) => a.name.localeCompare(b.name));

    if (entries.length === 0) {
        fileListEl.innerHTML = '<div style="padding:20px; color:#777;">Нет файлов .PRSH, .PRSHX или .txt</div>';
        return;
    }

    entries.forEach(entry => {
        const div = document.createElement('div');
        div.className = 'file-item';
        
        // Настройка иконок в зависимости от расширения
        let iconText = '📄';
        let iconClass = 'txt';
        if (entry.name.toLowerCase().endsWith('.prsh')) { iconText = '🤖'; iconClass = 'prsh'; }
        if (entry.name.toLowerCase().endsWith('.prshx')) { iconText = '🧩'; iconClass = 'prshx'; }

        div.innerHTML = `<span class="icon ${iconClass}">${iconText}</span> ${entry.name}`;
        div.onclick = () => openFile(entry, div);
        fileListEl.appendChild(div);
    });
}

/**
 * Открывает выбранный файл в редакторе.
 */
async function openFile(fileHandle, uiElement) {
    // Подсветка активного файла
    document.querySelectorAll('.file-item').forEach(el => el.classList.remove('active'));
    if(uiElement) uiElement.classList.add('active');

    // Проверка несохраненных изменений
    if (isModified) {
        if (!confirm('Есть несохраненные изменения. Продолжить без сохранения?')) return;
    }

    currentFileHandle = fileHandle;
    const file = await fileHandle.getFile();
    const text = await file.text();

    editor.value = text;
    tabNameEl.textContent = file.name;
    tabNameEl.classList.remove('unsaved');
    isModified = false;
    statusMsg.textContent = `Редактирование: ${file.name}`;
}

/**
 * Сохраняет текущее содержимое редактора в текущий файл.
 */
async function saveFile() {
    if (!currentFileHandle) {
        alert('Сначала создайте или откройте файл!');
        return;
    }

    try {
        const writable = await currentFileHandle.createWritable();
        await writable.write(editor.value);
        await writable.close();
        
        isModified = false;
        tabNameEl.classList.remove('unsaved');
        statusMsg.textContent = 'Файл сохранен!';
        setTimeout(() => statusMsg.textContent = 'Ready', 2000);
    } catch (err) {
        console.error(err);
        alert('Ошибка при сохранении. Убедитесь, что у Roode есть права на запись.');
    }
}

/**
 * Создает новый файл с нужным расширением (.PRSH, .PRSHX, .TXT).
 */
async function createNewFile(ext) {
    if (!directoryHandle) {
        alert('Сначала откройте папку!');
        return;
    }

    const fileName = prompt(`Введите имя файла (без .${ext}):`, ext === 'PRSH' ? "ai_firmware_v2" : "new_addon");
    if (!fileName) return;

    const fullName = `${fileName}.${ext}`;

    try {
        // Создаем файл
        const newFileHandle = await directoryHandle.getFileHandle(fullName, { create: true });
        
        // Если это .PRSH, записываем RuPL шаблон
        if (ext === 'PRSH') {
            const writable = await newFileHandle.createWritable();
            await writable.write(RUPL_TEMPLATE);
            await writable.close();
        }

        await listFiles();
        
        // Открываем созданный файл
        const allItems = document.querySelectorAll('.file-item');
        for (let item of allItems) {
            if (item.textContent.trim().endsWith(fullName)) {
                openFile(newFileHandle, item);
                break;
            }
        }
    } catch (err) {
        console.error(err);
        alert('Не удалось создать файл (возможно имя занято или нет прав).');
    }
}