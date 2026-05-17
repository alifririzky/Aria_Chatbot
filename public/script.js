const form = document.getElementById('chat-form');
const input = document.getElementById('user-input');
const chatBox = document.getElementById('chat-box');
const imageUpload = document.getElementById('image-upload');
const imagePreviewContainer = document.getElementById('image-preview-container');
const imagePreview = document.getElementById('image-preview');
const removeImageBtn = document.getElementById('remove-image');
const submitBtn = document.getElementById('send-btn');
const moduleBtns = document.querySelectorAll('.module-btn');

document.addEventListener('DOMContentLoaded', () => {
    const sidebar = document.getElementById('sidebar');
    const toggleBtn = document.getElementById('toggle-sidebar');
    
    toggleBtn.addEventListener('click', () => {
        sidebar.classList.toggle('collapsed');
    });

    const chatForm = document.getElementById('chat-form');
    const welcomeScreen = document.getElementById('welcome-screen');

    chatForm.addEventListener('submit', () => {
        if (welcomeScreen && !welcomeScreen.classList.contains('hidden')) {
            welcomeScreen.classList.add('hidden');
            welcomeScreen.style.display = 'none';
        }
    });
});

let conversation = JSON.parse(localStorage.getItem('aria_memory')) || [];
const MAX_MEMORY = 20;

let currentBase64Image = null;
let currentMimeType = null;

window.addEventListener('DOMContentLoaded', () => {
    conversation.forEach(msg => {
        let imgSrc = null;
        if (msg.inlineData) {
            imgSrc = `data:${msg.inlineData.mimeType};base64,${msg.inlineData.data}`;
        }
        appendMessage(msg.role === 'user' ? 'user' : 'bot', msg.text, imgSrc);
    });
});

function updateActiveModuleUI(moduleName) {
    moduleBtns.forEach(btn => btn.classList.remove('active'));

    if (moduleName === 'PROMPT_STUDIO') {
        moduleBtns[0].classList.add('active');
    } else if (moduleName === 'VISUAL_CRITIC') {
        moduleBtns[1].classList.add('active');
    } else if (moduleName === 'DAILY_BRIEF') {
        moduleBtns[2].classList.add('active');
    }
}

moduleBtns.forEach(btn => {
    btn.addEventListener('click', function() {
        moduleBtns.forEach(b => b.classList.remove('active'));
        this.classList.add('active');
    });
});

function saveMemory() {
    if (conversation.length > MAX_MEMORY) {
        conversation = conversation.slice(conversation.length - MAX_MEMORY);
    }
    localStorage.setItem('aria_memory', JSON.stringify(conversation));
}

imageUpload.addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(event) {
            currentBase64Image = event.target.result.split(',')[1]; 
            currentMimeType = file.type;
            imagePreview.src = event.target.result;
            imagePreviewContainer.classList.remove('hidden');
        };
        reader.readAsDataURL(file);
    }
});

removeImageBtn.addEventListener('click', () => {
    currentBase64Image = null;
    currentMimeType = null;
    imageUpload.value = '';
    imagePreviewContainer.classList.add('hidden');
});

form.addEventListener('submit', async function (e) {
    e.preventDefault();
    const userMessage = input.value.trim();
    if (!userMessage && !currentBase64Image) return;

    const newMessage = { role: 'user', text: userMessage };
    let imgSrcForUI = null;

    if (currentBase64Image) {
        newMessage.inlineData = {
            mimeType: currentMimeType,
            data: currentBase64Image
        };
        imgSrcForUI = imagePreview.src;
    }

    appendMessage('user', userMessage, imgSrcForUI);
    conversation.push(newMessage);
    saveMemory();

    input.value = '';
    removeImageBtn.click();
    input.disabled = true;
    submitBtn.disabled = true;

    const thinkingMessage = appendMessage('bot', '<div class="typing-indicator"><span></span><span></span><span></span></div>');

    try {
        const activeModel = document.getElementById('model-selector').value;

        const response = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                conversation: conversation,
                selectedModel: activeModel 
            }),
        });

        if (!response.ok) throw new Error('Network error dari server.');
        const data = await response.json();

        if (data.result) {
            thinkingMessage.innerHTML = `<div class="msg-content">${formatText(data.result)}</div>`;
            conversation.push({ role: 'bot', text: data.result });
            saveMemory();

            if (data.activeModule) {
                updateActiveModuleUI(data.activeModule);
            }
        } else {
            throw new Error('Tidak ada respon dari ARIA.');
        }
    } catch (error) {
        thinkingMessage.innerHTML = `<div class="msg-content error" style="color: #ff4444;">Error: ${error.message}</div>`;
        conversation.pop();
        saveMemory();
    } finally {
        input.disabled = false;
        submitBtn.disabled = false;
        input.focus();
        chatBox.scrollTop = chatBox.scrollHeight;
    }
});

function appendMessage(sender, text, imgSrc = null) {
    const msg = document.createElement('div');
    msg.classList.add('message', sender);
    
    let contentHtml = '';

    if (imgSrc) {
        contentHtml += `<img src="${imgSrc}" class="chat-image" />`;
    }

    if (text) {
        if (sender === 'bot') {
            let processedText = formatText(text);
            processedText = processedText.replace(/---/g, '<hr class="bot-divider">');
            
            contentHtml += `<div class="msg-content">${processedText}</div>`;
        } else {
            contentHtml += `<div class="msg-content">${formatText(text)}</div>`;
        }
    }
    
    msg.innerHTML = contentHtml;
    chatBox.appendChild(msg);
    chatBox.scrollTop = chatBox.scrollHeight;
    
    return msg;
}

function formatText(text) {
    if (!text) return '';
    let formatted = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    formatted = formatted.replace(/\n/g, '<br>');
    return formatted;
}