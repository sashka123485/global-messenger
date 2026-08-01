// ========== Глобальные переменные ==========
let currentUser = null;
let ws = null;
let currentChat = null;
let currentChatType = null;
let currentGroupName = null;
let callState = null;
let localStream = null;
let remoteStream = null;
let isMuted = false;
let isCameraOff = false;
let messageListeners = [];

// ========== DOM элементы ==========
const authPage = document.getElementById('authPage');
const app = document.getElementById('app');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const loginUsername = document.getElementById('loginUsername');
const loginPassword = document.getElementById('loginPassword');
const regUsername = document.getElementById('regUsername');
const regPassword = document.getElementById('regPassword');
const regDisplayName = document.getElementById('regDisplayName');
const currentUserDisplay = document.getElementById('currentUserDisplay');
const userAvatar = document.getElementById('userAvatar');
const logoutBtn = document.getElementById('logoutBtn');
const settingsBtn = document.getElementById('settingsBtn');
const friendsList = document.getElementById('friendsList');
const groupsList = document.getElementById('groupsList');
const channelsList = document.getElementById('channelsList');
const addFriendBtn = document.getElementById('addFriendBtn');
const friendNameInput = document.getElementById('friendNameInput');
const createGroupBtn = document.getElementById('createGroupBtn');
const groupNameInput = document.getElementById('groupNameInput');
const createChannelBtn = document.getElementById('createChannelBtn');
const channelNameInput = document.getElementById('channelNameInput');
const chatUser = document.getElementById('chatUser');
const chatStatus = document.getElementById('chatStatus');
const chatAvatar = document.getElementById('chatAvatar');
const onlineDot = document.getElementById('onlineDot');
const messagesContainer = document.getElementById('messagesContainer');
const messageInput = document.getElementById('messageInput');
const sendBtn = document.getElementById('sendMessageBtn');
const settingsModal = document.getElementById('settingsModal');
const settingsAvatar = document.getElementById('settingsAvatar');
const settingsDisplayName = document.getElementById('settingsDisplayName');
const settingsStatus = document.getElementById('settingsStatus');
const settingsNewPassword = document.getElementById('settingsNewPassword');
const settingsConfirmPassword = document.getElementById('settingsConfirmPassword');
const changeAvatarBtn = document.getElementById('changeAvatarBtn');
const avatarInput = document.getElementById('avatarInput');
const saveSettingsBtn = document.getElementById('saveSettingsBtn');
const membersBtn = document.getElementById('membersBtn');
const membersModal = document.getElementById('membersModal');
const membersModalClose = document.getElementById('membersModalClose');
const membersModalTitle = document.getElementById('membersModalTitle');
const membersCount = document.getElementById('membersCount');
const membersOnline = document.getElementById('membersOnline');
const membersSearchInput = document.getElementById('membersSearchInput');
const membersListContainer = document.getElementById('membersListContainer');
const groupModal = document.getElementById('groupModal');
const groupEditName = document.getElementById('groupEditName');
const groupMembersList = document.getElementById('groupMembersList');
const groupAddMember = document.getElementById('groupAddMember');
const groupAddMemberBtn = document.getElementById('groupAddMemberBtn');
const groupSaveBtn = document.getElementById('groupSaveBtn');
const groupDeleteBtn = document.getElementById('groupDeleteBtn');
const groupModalClose = document.getElementById('groupModalClose');
const audioCallBtn = document.getElementById('audioCallBtn');
const videoCallBtn = document.getElementById('videoCallBtn');
const callOverlay = document.getElementById('callOverlay');
const localVideo = document.getElementById('localVideo');
const remoteVideo = document.getElementById('remoteVideo');
const hangupBtn = document.getElementById('hangupBtn');
const toggleMicBtn = document.getElementById('toggleMicBtn');
const toggleCameraBtn = document.getElementById('toggleCameraBtn');
const callUserName = document.getElementById('callUserName');
const callAvatar = document.getElementById('callAvatar');
const callCloseBtn = document.getElementById('callCloseBtn');
const callParticipantName = document.getElementById('callParticipantName');
const onlineCount = document.getElementById('onlineCount');
const searchInput = document.getElementById('searchInput');
const friendsBadge = document.getElementById('friendsBadge');
const groupsBadge = document.getElementById('groupsBadge');
const channelsBadge = document.getElementById('channelsBadge');

// ========== API функции ==========
async function apiRequest(url, options = {}) {
    try {
        const response = await fetch(url, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...options.headers
            }
        });
        return await response.json();
    } catch (error) {
        console.error('API Error:', error);
        return { success: false, error: 'Ошибка соединения с сервером' };
    }
}

// ========== WebSocket ==========
function connectWebSocket(username) {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}`;
    ws = new WebSocket(wsUrl);

    ws.onopen = () => {
        console.log('WebSocket connected');
        ws.send(JSON.stringify({
            type: 'auth',
            username: username
        }));
    };

    ws.onmessage = (event) => {
        try {
            const data = JSON.parse(event.data);
            handleWebSocketMessage(data);
        } catch (error) {
            console.error('WebSocket message error:', error);
        }
    };

    ws.onclose = () => {
        console.log('WebSocket disconnected');
        setTimeout(() => {
            if (currentUser) connectWebSocket(currentUser);
        }, 3000);
    };

    ws.onerror = (error) => {
        console.error('WebSocket error:', error);
    };
}

function handleWebSocketMessage(data) {
    switch (data.type) {
        case 'user_online':
            updateUserStatus(data.username, 'online');
            break;
        case 'user_offline':
            updateUserStatus(data.username, 'offline');
            break;
        case 'online_users':
            updateOnlineUsers(data.users);
            break;
        case 'new_message':
            if (data.chatId === getCurrentChatId()) {
                renderMessages();
            }
            updateLastMessages();
            break;
        case 'message_sent':
            // Подтверждение отправки
            break;
        case 'typing':
            if (data.from && data.chatId === getCurrentChatId()) {
                showTypingIndicator(data.from);
            }
            break;
        case 'status_change':
            updateUserStatus(data.username, data.status);
            break;
        case 'call':
            handleCall(data);
            break;
        default:
            console.log('Unknown message type:', data.type);
    }
}

function getCurrentChatId() {
    if (!currentChat) return null;
    if (currentChatType === 'private') {
        return `private_${[currentUser, currentChat].sort().join('_')}`;
    } else if (currentChatType === 'group') {
        return `group_${currentChat}`;
    } else {
        return `channel_${currentChat}`;
    }
}

function updateUserStatus(username, status) {
    // Обновляем статусы в списках
    document.querySelectorAll('.friend-item').forEach(item => {
        const nameEl = item.querySelector('.name');
        if (nameEl && nameEl.textContent === username) {
            const statusEl = item.querySelector('.status');
            if (statusEl) {
                statusEl.className = `status ${status}`;
                statusEl.textContent = getStatusText(status);
            }
        }
    });
    updateOnlineCount();
}

function updateOnlineUsers(users) {
    onlineCount.textContent = `🟢 ${users.length} онлайн`;
}

function updateOnlineCount() {
    // Подсчитываем онлайн пользователей
    const onlineUsers = document.querySelectorAll('.friend-item .status.online');
    onlineCount.textContent = `🟢 ${onlineUsers.length} онлайн`;
}

function getStatusText(status) {
    const map = {
        'online': '🟢 Онлайн',
        'away': '🟡 Отошел',
        'busy': '🔴 Занят',
        'offline': '⚫ Не в сети'
    };
    return map[status] || '🟢 Онлайн';
}

function showTypingIndicator(from) {
    const status = document.getElementById('chatStatus');
    if (status) {
        status.textContent = `${from} печатает...`;
        setTimeout(() => {
            if (currentChat) {
                updateChatStatus();
            }
        }, 2000);
    }
}

function updateLastMessages() {
    renderFriends();
    renderGroups();
    renderChannels();
}

// ========== Аутентификация ==========
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = loginUsername.value.trim();
    const password = loginPassword.value.trim();

    const result = await apiRequest('/api/login', {
        method: 'POST',
        body: JSON.stringify({ username, password })
    });

    if (result.success) {
        currentUser = username;
        document.getElementById('authPage').style.display = 'none';
        document.getElementById('app').style.display = 'flex';
        initializeApp();
    } else {
        alert(result.error || 'Ошибка входа');
    }
});

registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = regUsername.value.trim();
    const password = regPassword.value.trim();
    const passwordConfirm = document.getElementById('regPasswordConfirm').value.trim();
    const displayName = regDisplayName.value.trim();
    const statusEl = document.getElementById('registerStatus');

    statusEl.className = 'register-status';
    statusEl.style.display = 'none';

    if (!username || username.length < 3) {
        showRegisterError('Имя минимум 3 символа');
        return;
    }
    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
        showRegisterError('Только латиница, цифры и подчеркивание');
        return;
    }
    if (!password || password.length < 3) {
        showRegisterError('Пароль минимум 3 символа');
        return;
    }
    if (password !== passwordConfirm) {
        showRegisterError('Пароли не совпадают');
        return;
    }

    const result = await apiRequest('/api/register', {
        method: 'POST',
        body: JSON.stringify({ username, password, displayName })
    });

    if (result.success) {
        statusEl.className = 'register-status success';
        statusEl.textContent = `✅ Регистрация успешна! Добро пожаловать, ${displayName || username}!`;
        statusEl.style.display = 'block';

        regUsername.value = '';
        regPassword.value = '';
        document.getElementById('regPasswordConfirm').value = '';
        regDisplayName.value = '';

        setTimeout(() => {
            document.querySelector('[data-tab="login"]').click();
            loginUsername.value = username;
            loginPassword.value = password;
            statusEl.style.display = 'none';
        }, 1500);
    } else {
        showRegisterError(result.error || 'Ошибка регистрации');
    }
});

function showRegisterError(message) {
    const statusEl = document.getElementById('registerStatus');
    statusEl.className = 'register-status error';
    statusEl.textContent = `❌ ${message}`;
    statusEl.style.display = 'block';
}

// ========== Инициализация приложения ==========
async function initializeApp() {
    connectWebSocket(currentUser);
    await loadUserData();
    renderFriends();
    renderGroups();
    renderChannels();
    setupSidebarTabs();
    setupSearch();
    updateBadges();

    const friends = await getFriends();
    if (friends.length > 0) {
        selectChat(friends[0].username, 'private');
    } else {
        const groups = await getGroups();
        if (groups.length > 0) {
            selectChat(groups[0].name, 'group');
        } else {
            const channels = await getChannels();
            if (channels.length > 0) {
                selectChat(channels[0].name, 'channel');
            }
        }
    }
}

async function loadUserData() {
    const result = await apiRequest(`/api/user/${currentUser}`);
    if (result.success) {
        const user = result.user;
        currentUserDisplay.textContent = user.displayName || currentUser;
        userAvatar.src = user.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.displayName || currentUser)}&background=667eea&color=fff&size=64`;
        document.title = `Global Messenger - ${user.displayName || currentUser}`;
    }
}

// ========== Получение данных ==========
async function getFriends() {
    const result = await apiRequest(`/api/friends/${currentUser}`);
    return result.success ? result.friends : [];
}

async function getGroups() {
    const result = await apiRequest(`/api/groups/${currentUser}`);
    return result.success ? result.groups : [];
}

async function getChannels() {
    const result = await apiRequest(`/api/channels/${currentUser}`);
    return result.success ? result.channels : [];
}

// ========== Рендер друзей ==========
async function renderFriends() {
    const friends = await getFriends();
    friendsList.innerHTML = '';
    friendsBadge.textContent = friends.length;

    if (friends.length === 0) {
        friendsList.innerHTML = `
            <div style="padding: 30px 20px; text-align: center; color: rgba(255,255,255,0.3);">
                <i class="fas fa-user-friends" style="font-size: 32px; display: block; margin-bottom: 10px;"></i>
                Нет друзей
            </div>
        `;
        return;
    }

    friends.forEach(friend => {
        const div = document.createElement('div');
        div.className = `friend-item ${currentChat === friend.username && currentChatType === 'private' ? 'active' : ''}`;
        const avatar = friend.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(friend.displayName)}&background=667eea&color=fff&size=40`;
        
        div.innerHTML = `
            <div class="info">
                <img src="${avatar}" alt="${friend.username}" class="mini-avatar">
                <div style="flex:1; min-width:0;">
                    <div class="name">${friend.displayName}</div>
                    <div class="last-message">${getLastMessage(friend.username)}</div>
                </div>
                <div class="status ${friend.status}">${getStatusText(friend.status)}</div>
            </div>
            <div class="friend-actions">
                <button data-friend="${friend.username}" class="select-friend"><i class="fas fa-comment"></i></button>
                <button data-friend="${friend.username}" class="remove-friend"><i class="fas fa-times"></i></button>
            </div>
        `;
        friendsList.appendChild(div);

        div.querySelector('.select-friend').addEventListener('click', (e) => {
            e.stopPropagation();
            selectChat(friend.username, 'private');
        });

        div.querySelector('.remove-friend').addEventListener('click', async (e) => {
            e.stopPropagation();
            if (confirm(`Удалить друга ${friend.displayName}?`)) {
                await apiRequest('/api/friends/remove', {
                    method: 'POST',
                    body: JSON.stringify({ username: currentUser, friend: friend.username })
                });
                renderFriends();
                if (currentChat === friend.username && currentChatType === 'private') {
                    resetChat();
                }
            }
        });

        div.addEventListener('click', () => {
            selectChat(friend.username, 'private');
        });
    });
}

// ========== Рендер групп ==========
async function renderGroups() {
    const groups = await getGroups();
    groupsList.innerHTML = '';
    groupsBadge.textContent = groups.length;

    if (groups.length === 0) {
        groupsList.innerHTML = `
            <div style="padding: 30px 20px; text-align: center; color: rgba(255,255,255,0.3);">
                <i class="fas fa-users-cog" style="font-size: 32px; display: block; margin-bottom: 10px;"></i>
                Нет групп
            </div>
        `;
        return;
    }

    groups.forEach(group => {
        const div = document.createElement('div');
        div.className = `friend-item ${currentChat === group.name && currentChatType === 'group' ? 'active' : ''}`;
        
        div.innerHTML = `
            <div class="info">
                <div style="width: 42px; height: 42px; border-radius: 50%; background: linear-gradient(135deg, #667eea, #764ba2); display: flex; align-items: center; justify-content: center; color: #fff; font-size: 18px; flex-shrink: 0;">
                    <i class="fas fa-users"></i>
                </div>
                <div style="flex:1;">
                    <div class="name">${group.name}</div>
                    <div class="last-message">${group.membersCount} участников • ${getGroupLastMessage(group.name)}</div>
                </div>
            </div>
            <div class="friend-actions">
                <button data-group="${group.name}" class="select-group"><i class="fas fa-comment"></i></button>
                <button data-group="${group.name}" class="edit-group"><i class="fas fa-cog"></i></button>
            </div>
        `;
        groupsList.appendChild(div);

        div.querySelector('.select-group').addEventListener('click', (e) => {
            e.stopPropagation();
            selectChat(group.name, 'group');
        });

        div.querySelector('.edit-group').addEventListener('click', (e) => {
            e.stopPropagation();
            openGroupSettings(group.name);
        });

        div.addEventListener('click', () => {
            selectChat(group.name, 'group');
        });
    });
}

// ========== Рендер каналов ==========
async function renderChannels() {
    const channels = await getChannels();
    channelsList.innerHTML = '';
    channelsBadge.textContent = channels.length;

    if (channels.length === 0) {
        channelsList.innerHTML = `
            <div style="padding: 30px 20px; text-align: center; color: rgba(255,255,255,0.3);">
                <i class="fas fa-bullhorn" style="font-size: 32px; display: block; margin-bottom: 10px;"></i>
                Нет каналов
            </div>
        `;
        return;
    }

    channels.forEach(channel => {
        const div = document.createElement('div');
        div.className = `friend-item ${currentChat === channel.name && currentChatType === 'channel' ? 'active' : ''}`;
        
        div.innerHTML = `
            <div class="info">
                <div style="width: 42px; height: 42px; border-radius: 50%; background: linear-gradient(135deg, #ffd93d, #ff6b6b); display: flex; align-items: center; justify-content: center; color: #fff; font-size: 18px; flex-shrink: 0;">
                    <i class="fas fa-bullhorn"></i>
                </div>
                <div style="flex:1;">
                    <div class="name">${channel.name}</div>
                    <div class="last-message">${channel.subscribersCount || 0} подписчиков</div>
                </div>
            </div>
            <div class="friend-actions">
                <button data-channel="${channel.name}" class="select-channel"><i class="fas fa-comment"></i></button>
            </div>
        `;
        channelsList.appendChild(div);

        div.querySelector('.select-channel').addEventListener('click', (e) => {
            e.stopPropagation();
            selectChat(channel.name, 'channel');
        });

        div.addEventListener('click', () => {
            selectChat(channel.name, 'channel');
        });
    });
}

// ========== Получение последних сообщений ==========
function getLastMessage(friend) {
    const chatId = `private_${[currentUser, friend].sort().join('_')}`;
    const messages = JSON.parse(localStorage.getItem(`messages_${chatId}`) || '[]');
    if (messages.length === 0) return 'Нет сообщений';
    const last = messages[messages.length - 1];
    return last.from === currentUser ? `Вы: ${last.text}` : last.text;
}

function getGroupLastMessage(group) {
    const chatId = `group_${group}`;
    const messages = JSON.parse(localStorage.getItem(`messages_${chatId}`) || '[]');
    if (messages.length === 0) return 'Нет сообщений';
    const last = messages[messages.length - 1];
    const sender = last.from === currentUser ? 'Вы' : last.from;
    return `${sender}: ${last.text}`;
}

// ========== Выбор чата ==========
function selectChat(chatId, type) {
    currentChat = chatId;
    currentChatType = type;
    
    if (type === 'private') {
        chatUser.textContent = chatId;
        chatStatus.textContent = 'В сети';
        chatAvatar.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(chatId)}&background=667eea&color=fff&size=64`;
        onlineDot.className = 'online-dot online';
    } else if (type === 'group') {
        chatUser.textContent = `👥 ${chatId}`;
        chatStatus.textContent = 'Группа';
        chatAvatar.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(chatId)}&background=667eea&color=fff&size=64&length=2`;
        onlineDot.className = 'online-dot online';
    } else {
        chatUser.textContent = `📢 ${chatId}`;
        chatStatus.textContent = 'Канал';
        chatAvatar.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(chatId)}&background=ffd93d&color=fff&size=64&length=2`;
        onlineDot.className = 'online-dot online';
    }
    
    renderFriends();
    renderGroups();
    renderChannels();
    renderMessages();
}

function resetChat() {
    currentChat = null;
    currentChatType = null;
    chatUser.textContent = 'Выберите диалог';
    chatStatus.textContent = 'В сети';
    chatAvatar.src = '';
    onlineDot.className = 'online-dot online';
    messagesContainer.innerHTML = `
        <div class="empty-chat">
            <div class="empty-icon"><i class="fas fa-comments"></i></div>
            <h3>Выберите диалог</h3>
            <p>Начните общение с другом, группой или канале</p>
        </div>
    `;
}

function updateChatStatus() {
    if (currentChatType === 'private') {
        chatStatus.textContent = 'В сети';
    } else if (currentChatType === 'group') {
        chatStatus.textContent = 'Группа';
    } else {
        chatStatus.textContent = 'Канал';
    }
}

// ========== Рендер сообщений ==========
async function renderMessages() {
    if (!currentChat) {
        resetChat();
        return;
    }
    
    let chatId;
    if (currentChatType === 'private') {
        chatId = `private_${[currentUser, currentChat].sort().join('_')}`;
    } else if (currentChatType === 'group') {
        chatId = `group_${currentChat}`;
    } else {
        chatId = `channel_${currentChat}`;
    }
    
    const result = await apiRequest(`/api/messages/${chatId}`);
    const msgs = result.success ? result.messages : [];
    
    messagesContainer.innerHTML = '';
    if (msgs.length === 0) {
        messagesContainer.innerHTML = `
            <div class="empty-chat">
                <div class="empty-icon"><i class="fas fa-comment-dots"></i></div>
                <h3>Нет сообщений</h3>
                <p>Напишите первое сообщение!</p>
            </div>
        `;
        return;
    }
    
    msgs.forEach(msg => {
        const div = document.createElement('div');
        div.className = `message ${msg.from === currentUser ? 'own' : ''}`;
        const senderName = msg.from === currentUser ? 'Вы' : msg.from;
        
        div.innerHTML = `
            ${msg.from !== currentUser ? `<div class="sender">${senderName}</div>` : ''}
            <div class="text">${msg.text}</div>
            <div class="time">${formatTime(msg.time)} ${msg.from === currentUser ? '<i class="fas fa-check-double"></i>' : ''}</div>
        `;
        messagesContainer.appendChild(div);
    });
    scrollMessages();
}

function formatTime(time) {
    const date = new Date(time);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function scrollMessages() {
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

// ========== Отправка сообщения ==========
async function sendMessage() {
    if (!currentChat) {
        alert('Выберите диалог');
        return;
    }
    
    const text = messageInput.value.trim();
    if (!text) return;
    
    let chatId;
    if (currentChatType === 'private') {
        chatId = `private_${[currentUser, currentChat].sort().join('_')}`;
    } else if (currentChatType === 'group') {
        chatId = `group_${currentChat}`;
    } else {
        chatId = `channel_${currentChat}`;
    }
    
    const result = await apiRequest('/api/messages/send', {
        method: 'POST',
        body: JSON.stringify({
            chatId,
            from: currentUser,
            text,
            chatType: currentChatType
        })
    });
    
    if (result.success) {
        messageInput.value = '';
        renderMessages();
        renderFriends();
        renderGroups();
        renderChannels();
        
        // Отправляем через WebSocket
        if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({
                type: 'message',
                chatId,
                from: currentUser,
                text,
                chatType: currentChatType
            }));
        }
    }
}

// ========== Добавление друга ==========
addFriendBtn.addEventListener('click', async () => {
    const friendName = friendNameInput.value.trim();
    if (!friendName) {
        alert('Введите имя пользователя');
        return;
    }
    
    if (friendName === currentUser) {
        alert('Нельзя добавить самого себя');
        return;
    }
    
    const result = await apiRequest('/api/friends/add', {
        method: 'POST',
        body: JSON.stringify({ username: currentUser, friend: friendName })
    });
    
    if (result.success) {
        friendNameInput.value = '';
        renderFriends();
        updateBadges();
        alert(`Пользователь ${friendName} добавлен в друзья!`);
    } else {
        alert('Ошибка добавления друга');
    }
});

// ========== Создание группы ==========
createGroupBtn.addEventListener('click', async () => {
    const groupName = groupNameInput.value.trim();
    if (!groupName) {
        alert('Введите название группы');
        return;
    }
    
    const result = await apiRequest('/api/groups/create', {
        method: 'POST',
        body: JSON.stringify({ username: currentUser, groupName })
    });
    
    if (result.success) {
        groupNameInput.value = '';
        renderGroups();
        updateBadges();
        alert(`Группа "${groupName}" создана!`);
        selectChat(groupName, 'group');
    } else {
        alert('Группа с таким именем уже существует');
    }
});

// ========== Создание канала ==========
createChannelBtn.addEventListener('click', async () => {
    const channelName = channelNameInput.value.trim();
    if (!channelName) {
        alert('Введите название канала');
        return;
    }
    
    const result = await apiRequest('/api/channels/create', {
        method: 'POST',
        body: JSON.stringify({ username: currentUser, channelName })
    });
    
    if (result.success) {
        channelNameInput.value = '';
        renderChannels();
        updateBadges();
        alert(`Канал "${channelName}" создан!`);
    } else {
        alert('Канал с таким именем уже существует');
    }
});

// ========== Управление группой ==========
async function openGroupSettings(groupName) {
    currentGroupName = groupName;
    groupEditName.value = groupName;
    
    const result = await apiRequest(`/api/groups/${groupName}/members`);
    if (result.success) {
        renderGroupMembers(result.members);
    }
    groupModal.classList.add('active');
}

function renderGroupMembers(members) {
    groupMembersList.innerHTML = '';
    members.forEach(member => {
        const div = document.createElement('div');
        div.style.cssText = 'display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; border-radius: 8px; margin-bottom: 4px; background: rgba(255,255,255,0.03);';
        const isOwner = member.username === currentUser;
        div.innerHTML = `
            <span>${member.displayName || member.username}</span>
            ${!isOwner ? `<button class="btn btn-danger" style="padding: 4px 12px; font-size: 12px;" onclick="removeMember('${member.username}')">✖</button>` : '<span style="color: rgba(255,255,255,0.3); font-size: 12px;">👑 Создатель</span>'}
        `;
        groupMembersList.appendChild(div);
    });
}

window.removeMember = async function(member) {
    if (confirm(`Удалить ${member} из группы?`)) {
        const result = await apiRequest('/api/groups/members/remove', {
            method: 'POST',
            body: JSON.stringify({ groupName: currentGroupName, member })
        });
        if (result.success) {
            const membersResult = await apiRequest(`/api/groups/${currentGroupName}/members`);
            if (membersResult.success) {
                renderGroupMembers(membersResult.members);
                renderGroups();
            }
        }
    }
};

groupAddMemberBtn.addEventListener('click', async () => {
    const member = groupAddMember.value.trim();
    if (!member) {
        alert('Введите имя пользователя');
        return;
    }
    
    const result = await apiRequest('/api/groups/members/add', {
        method: 'POST',
        body: JSON.stringify({ groupName: currentGroupName, member })
    });
    
    if (result.success) {
        groupAddMember.value = '';
        const membersResult = await apiRequest(`/api/groups/${currentGroupName}/members`);
        if (membersResult.success) {
            renderGroupMembers(membersResult.members);
            renderGroups();
        }
        alert(`${member} добавлен в группу!`);
    } else {
        alert('Ошибка добавления участника');
    }
});

groupSaveBtn.addEventListener('click', async () => {
    const newName = groupEditName.value.trim();
    if (!newName) {
        alert('Введите название группы');
        return;
    }
    
    if (newName !== currentGroupName) {
        // Здесь нужно переименование группы
        // В данной версии просто обновляем локальное состояние
        alert('Переименование групп в разработке');
    }
    groupModal.classList.remove('active');
});

groupDeleteBtn.addEventListener('click', async () => {
    if (confirm(`Удалить группу "${currentGroupName}"?`)) {
        const result = await apiRequest('/api/groups/delete', {
            method: 'POST',
            body: JSON.stringify({ username: currentUser, groupName: currentGroupName })
        });
        if (result.success) {
            groupModal.classList.remove('active');
            renderGroups();
            updateBadges();
            if (currentChat === currentGroupName && currentChatType === 'group') {
                resetChat();
            }
            alert('Группа удалена');
        }
    }
});

groupModalClose.addEventListener('click', () => {
    groupModal.classList.remove('active');
});

groupModal.addEventListener('click', (e) => {
    if (e.target === this) {
        groupModal.classList.remove('active');
    }
});

// ========== Участники ==========
membersBtn.addEventListener('click', () => {
    if (!currentChat) {
        alert('Выберите диалог');
        return;
    }
    
    if (currentChatType === 'private') {
        showPrivateMembers(currentChat);
    } else if (currentChatType === 'group') {
        showGroupMembers(currentChat);
    } else if (currentChatType === 'channel') {
        showChannelMembers(currentChat);
    }
});

async function showGroupMembers(groupName) {
    membersModalTitle.textContent = `👥 ${groupName}`;
    
    const result = await apiRequest(`/api/groups/${groupName}/members`);
    if (result.success) {
        renderMembersList(result.members, 'group');
    }
    membersModal.classList.add('active');
}

async function showChannelMembers(channelName) {
    membersModalTitle.textContent = `📢 ${channelName}`;
    
    const result = await apiRequest(`/api/channels/${channelName}/subscribers`);
    if (result.success) {
        renderMembersList(result.subscribers, 'channel');
    }
    membersModal.classList.add('active');
}

async function showPrivateMembers(friend) {
    membersModalTitle.textContent = `👤 ${friend}`;
    
    const result = await apiRequest(`/api/user/${friend}`);
    if (result.success) {
        const user = result.user;
        const members = [{
            username: friend,
            displayName: user.displayName || friend,
            avatar: user.avatar || '',
            status: user.status || 'offline'
        }];
        renderMembersList(members, 'private');
    }
    membersModal.classList.add('active');
}

function renderMembersList(members, type) {
    membersListContainer.innerHTML = '';
    membersSearchInput.value = '';
    
    if (!members || members.length === 0) {
        membersListContainer.innerHTML = `
            <div style="padding: 30px; text-align: center; color: rgba(255,255,255,0.3);">
                <i class="fas fa-users" style="font-size: 32px; display: block; margin-bottom: 10px;"></i>
                Нет участников
            </div>
        `;
        membersCount.textContent = '0';
        membersOnline.textContent = '0';
        return;
    }
    
    const onlineCount = members.filter(m => m.status === 'online').length;
    membersCount.textContent = members.length;
    membersOnline.textContent = onlineCount;
    
    members.forEach(member => {
        const div = document.createElement('div');
        div.className = 'member-item';
        div.dataset.name = (member.displayName || member.username).toLowerCase();
        div.dataset.username = member.username.toLowerCase();
        
        const avatar = member.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(member.displayName || member.username)}&background=667eea&color=fff&size=40`;
        
        div.innerHTML = `
            <img src="${avatar}" alt="${member.username}" class="member-avatar">
            <div class="member-info">
                <div class="member-name">${member.displayName || member.username} ${member.username === currentUser ? '👤' : ''}</div>
                <div class="member-username">@${member.username}</div>
            </div>
            <div class="member-status ${member.status}">${getStatusText(member.status)}</div>
        `;
        membersListContainer.appendChild(div);
    });
}

membersModalClose.addEventListener('click', () => {
    membersModal.classList.remove('active');
});

membersModal.addEventListener('click', (e) => {
    if (e.target === this) {
        membersModal.classList.remove('active');
    }
});

membersSearchInput.addEventListener('input', function() {
    const query = this.value.toLowerCase();
    const items = document.querySelectorAll('.member-item');
    items.forEach(item => {
        const name = item.dataset.name || '';
        const username = item.dataset.username || '';
        item.style.display = (name.includes(query) || username.includes(query)) ? 'flex' : 'none';
    });
});

// ========== Настройки ==========
settingsBtn.addEventListener('click', async () => {
    const result = await apiRequest(`/api/user/${currentUser}`);
    if (result.success) {
        const user = result.user;
        settingsAvatar.src = user.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.displayName || currentUser)}&background=667eea&color=fff&size=128`;
        settingsDisplayName.value = user.displayName || currentUser;
        settingsStatus.value = user.status || 'online';
        settingsNewPassword.value = '';
        settingsConfirmPassword.value = '';
        settingsModal.classList.add('active');
    }
});

document.querySelector('.close').addEventListener('click', () => {
    settingsModal.classList.remove('active');
});

settingsModal.addEventListener('click', (e) => {
    if (e.target === this) {
        settingsModal.classList.remove('active');
    }
});

changeAvatarBtn.addEventListener('click', () => {
    avatarInput.click();
});

avatarInput.addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(event) {
            settingsAvatar.src = event.target.result;
        };
        reader.readAsDataURL(file);
    }
});

saveSettingsBtn.addEventListener('click', async () => {
    const displayName = settingsDisplayName.value.trim() || currentUser;
    const status = settingsStatus.value;
    const newPassword = settingsNewPassword.value.trim();
    const confirmPassword = settingsConfirmPassword.value.trim();
    const avatar = settingsAvatar.src;
    
    if (newPassword && newPassword !== confirmPassword) {
        alert('Пароли не совпадают');
        return;
    }
    
    const updates = {
        displayName,
        status,
        avatar
    };
    if (newPassword) {
        updates.password = newPassword;
    }
    
    const result = await apiRequest('/api/user/update', {
        method: 'POST',
        body: JSON.stringify({ username: currentUser, updates })
    });
    
    if (result.success) {
        settingsModal.classList.remove('active');
        await loadUserData();
        renderFriends();
        renderGroups();
        renderChannels();
        if (currentChat) {
            renderMessages();
        }
        alert('Настройки сохранены!');
    } else {
        alert('Ошибка сохранения');
    }
});

// ========== Выход ==========
logoutBtn.addEventListener('click', () => {
    if (confirm('Выйти из аккаунта?')) {
        if (ws) ws.close();
        currentUser = null;
        document.getElementById('app').style.display = 'none';
        document.getElementById('authPage').style.display = 'flex';
        loginUsername.value = '';
        loginPassword.value = '';
    }
});

// ========== Поиск ==========
function setupSearch() {
    searchInput.addEventListener('input', function() {
        const query = this.value.toLowerCase();
        document.querySelectorAll('.friend-item').forEach(item => {
            const name = item.querySelector('.name')?.textContent?.toLowerCase() || '';
            item.style.display = name.includes(query) ? 'flex' : 'none';
        });
    });
}

// ========== Вкладки ==========
function setupSidebarTabs() {
    document.querySelectorAll('.sidebar-menu-item').forEach(item => {
        item.addEventListener('click', function() {
            document.querySelectorAll('.sidebar-menu-item').forEach(i => i.classList.remove('active'));
            this.classList.add('active');
            
            const tabName = this.dataset.tab;
            document.querySelectorAll('.sidebar-content').forEach(c => c.classList.remove('active'));
            document.getElementById(tabName + 'Tab').classList.add('active');
        });
    });
}

function updateBadges() {
    // Badges обновляются при рендере
}

// ========== Обработчики чата ==========
sendBtn.addEventListener('click', sendMessage);
messageInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendMessage();
});

// ========== Вкладки аутентификации ==========
document.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', function() {
        document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
        this.classList.add('active');
        
        const tabName = this.dataset.tab;
        document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));
        document.getElementById(tabName + 'Form').classList.add('active');
    });
});

document.querySelectorAll('.btn-link').forEach(link => {
    link.addEventListener('click', function() {
        const tabName = this.dataset.tab;
        document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
        document.querySelector(`.auth-tab[data-tab="${tabName}"]`).classList.add('active');
        document.querySelectorAll('.auth-form').forEach(f => f.classList.remove('active'));
        document.getElementById(tabName + 'Form').classList.add('active');
    });
});

// ========== Звонки ==========
function startCall(type) {
    if (!currentChat) {
        alert('Выберите диалог');
        return;
    }
    
    if (currentChatType === 'channel') {
        alert('Звонки в каналах недоступны');
        return;
    }
    
    if (callState) {
        alert('Звонок уже активен');
        return;
    }

    let callTypeText = currentChatType === 'group' ? 'Групповой звонок' : 'Звонок';
    callUserName.textContent = `${callTypeText}: ${currentChat}`;
    callAvatar.src = chatAvatar.src || `https://ui-avatars.com/api/?name=${encodeURIComponent(currentChat)}&background=667eea&color=fff&size=64`;
    callParticipantName.textContent = currentChatType === 'group' ? '👥 Группа' : `👤 ${currentChat}`;

    callState = type;
    callOverlay.classList.add('active');
    document.getElementById('callStatus').textContent = 'Соединение...';

    navigator.mediaDevices.getUserMedia({ audio: true, video: type === 'video' })
        .then(stream => {
            localStream = stream;
            localVideo.srcObject = stream;
            document.getElementById('callStatus').textContent = 'В разговоре';

            // Эмуляция удаленного видео
            setTimeout(() => {
                const canvas = document.createElement('canvas');
                canvas.width = 640;
                canvas.height = 480;
                const ctx = canvas.getContext('2d');
                const gradient = ctx.createLinearGradient(0, 0, 640, 480);
                gradient.addColorStop(0, '#1a1a3e');
                gradient.addColorStop(1, '#2a2a5e');
                ctx.fillStyle = gradient;
                ctx.fillRect(0, 0, 640, 480);
                ctx.fillStyle = '#fff';
                ctx.font = '36px Arial';
                ctx.textAlign = 'center';
                ctx.fillText(`📹 ${currentChat}`, 320, 220);
                ctx.font = '18px Arial';
                ctx.fillStyle = 'rgba(255,255,255,0.5)';
                ctx.fillText('В режиме демонстрации', 320, 280);
                
                const fakeVideo = canvas.captureStream(30).getTracks()[0];
                const fakeStream = new MediaStream();
                fakeStream.addTrack(fakeVideo);
                
                const audioCtx = new AudioContext();
                const oscillator = audioCtx.createOscillator();
                const dst = audioCtx.createMediaStreamDestination();
                oscillator.connect(dst);
                oscillator.start();
                const fakeAudioTrack = dst.stream.getAudioTracks()[0];
                fakeStream.addTrack(fakeAudioTrack);

                remoteStream = fakeStream;
                remoteVideo.srcObject = fakeStream;
            }, 500);
        })
        .catch(err => {
            alert('Ошибка доступа к медиа: ' + err.message);
            endCall();
        });
}

function endCall() {
    callOverlay.classList.remove('active');
    if (localStream) {
        localStream.getTracks().forEach(t => t.stop());
        localStream = null;
    }
    if (remoteStream) {
        remoteStream.getTracks().forEach(t => t.stop());
        remoteStream = null;
    }
    callState = null;
    localVideo.srcObject = null;
    remoteVideo.srcObject = null;
    isMuted = false;
    isCameraOff = false;
    toggleMicBtn.innerHTML = '<i class="fas fa-microphone"></i>';
    toggleMicBtn.className = 'call-control-btn';
    toggleCameraBtn.innerHTML = '<i class="fas fa-video"></i>';
    toggleCameraBtn.className = 'call-control-btn';
}

audioCallBtn.addEventListener('click', () => startCall('audio'));
videoCallBtn.addEventListener('click', () => startCall('video'));
hangupBtn.addEventListener('click', endCall);
callCloseBtn.addEventListener('click', endCall);

toggleMicBtn.addEventListener('click', () => {
    if (localStream) {
        isMuted = !isMuted;
        localStream.getAudioTracks().forEach(t => t.enabled = !isMuted);
        toggleMicBtn.innerHTML = isMuted ? '<i class="fas fa-microphone-slash"></i>' : '<i class="fas fa-microphone"></i>';
        toggleMicBtn.className = `call-control-btn ${isMuted ? 'active' : ''}`;
    }
});

toggleCameraBtn.addEventListener('click', () => {
    if (localStream) {
        isCameraOff = !isCameraOff;
        localStream.getVideoTracks().forEach(t => t.enabled = !isCameraOff);
        toggleCameraBtn.innerHTML = isCameraOff ? '<i class="fas fa-video-slash"></i>' : '<i class="fas fa-video"></i>';
        toggleCameraBtn.className = `call-control-btn ${isCameraOff ? 'active' : ''}`;
    }
});

shareScreenBtn.addEventListener('click', () => {
    if (!localStream) return;
    navigator.mediaDevices.getDisplayMedia({ video: true })
        .then(screenStream => {
            const videoTrack = screenStream.getVideoTracks()[0];
            const oldTrack = localStream.getVideoTracks()[0];
            localStream.removeTrack(oldTrack);
            localStream.addTrack(videoTrack);
            localVideo.srcObject = localStream;
            
            videoTrack.onended = () => {
                navigator.mediaDevices.getUserMedia({ video: true })
                    .then(camStream => {
                        const newTrack = camStream.getVideoTracks()[0];
                        localStream.removeTrack(videoTrack);
                        localStream.addTrack(newTrack);
                        localVideo.srcObject = localStream;
                    });
            };
        })
        .catch(err => alert('Ошибка демонстрации экрана: ' + err.message));
});

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && callState) {
        endCall();
    }
});

// ========== Анализ силы пароля ==========
document.getElementById('regPassword').addEventListener('input', function() {
    const password = this.value;
    const strengthBar = document.querySelector('.password-strength .bar');
    const strengthText = document.querySelector('.password-strength-text');
    
    if (!strengthBar) return;
    
    let strength = 0;
    if (password.length >= 6) strength++;
    if (password.length >= 10) strength++;
    if (/[A-Z]/.test(password)) strength++;
    if (/[a-z]/.test(password)) strength++;
    if (/[0-9]/.test(password)) strength++;
    if (/[^a-zA-Z0-9]/.test(password)) strength++;
    
    strengthBar.className = 'bar';
    if (password.length === 0) {
        strengthBar.style.width = '0%';
        strengthText.textContent = '';
        return;
    }
    
    if (strength <= 2) {
        strengthBar.classList.add('weak');
        strengthText.textContent = 'Слабый пароль';
        strengthText.style.color = '#ff6b6b';
    } else if (strength <= 4) {
        strengthBar.classList.add('medium');
        strengthText.textContent = 'Средний пароль';
        strengthText.style.color = '#ffd93d';
    } else {
        strengthBar.classList.add('strong');
        strengthText.textContent = 'Надежный пароль';
        strengthText.style.color = '#51cf66';
    }
});

// ========== Проверка имени ==========
regUsername.addEventListener('input', function() {
    const username = this.value.trim();
    const hint = this.parentElement.querySelector('.form-hint');
    
    if (username.length >= 3) {
        if (/^[a-zA-Z0-9_]+$/.test(username)) {
            this.className = 'success';
            hint.textContent = '✅ Имя доступно';
            hint.className = 'form-hint success';
        } else {
            this.className = 'error';
            hint.textContent = '⚠️ Только латиница, цифры и подчеркивание';
            hint.className = 'form-hint error';
        }
    } else if (username.length > 0) {
        this.className = 'error';
        hint.textContent = '⚠️ Минимум 3 символа';
        hint.className = 'form-hint error';
    } else {
        this.className = '';
        hint.textContent = 'Только латиница, цифры и подчеркивание';
        hint.className = 'form-hint';
    }
});

// ========== Проверка паролей ==========
document.getElementById('regPasswordConfirm').addEventListener('input', function() {
    const password = document.getElementById('regPassword').value;
    const confirm = this.value;
    const hint = this.parentElement.querySelector('.form-hint');
    
    if (confirm.length > 0) {
        if (password === confirm) {
            this.className = 'success';
            hint.textContent = '✅ Пароли совпадают';
            hint.className = 'form-hint success';
        } else {
            this.className = 'error';
            hint.textContent = '⚠️ Пароли не совпадают';
            hint.className = 'form-hint error';
        }
    } else {
        this.className = '';
        hint.textContent = 'Повторите пароль';
        hint.className = 'form-hint';
    }
});

// ========== Call handlers ==========
function handleCall(data) {
    // Обработка входящих звонков
    if (data.action === 'offer') {
        if (confirm(`${data.from} звонит вам. Принять?`)) {
            // Принимаем звонок
            startCall(data.callType);
        }
    }
}

// ========== Инициализация ==========
console.log('🚀 Global Messenger загружен!');
console.log('👤 Тестовые пользователи: User_1/User_2/User_3 (пароль: 123)');
console.log('💡 Зарегистрируйте своего пользователя!');
