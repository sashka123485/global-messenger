const express = require('express');
const WebSocket = require('ws');
const http = require('http');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

// ========== Инициализация ==========
const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ========== Файловое хранилище ==========
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'data.json');

if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR);
}

function loadData() {
    try {
        if (fs.existsSync(DATA_FILE)) {
            const data = fs.readFileSync(DATA_FILE, 'utf8');
            return JSON.parse(data);
        }
    } catch (error) {
        console.error('Error loading data:', error);
    }
    return { 
        users: {}, 
        messages: {}, 
        groups: {}, 
        channels: {} 
    };
}

function saveData(data) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

let data = loadData();

// ========== Классы данных ==========
class UserManager {
    constructor() {
        this.users = data.users;
    }

    register(username, password, displayName) {
        if (this.users[username]) {
            return { success: false, error: 'Пользователь уже существует' };
        }
        if (username.length < 3) {
            return { success: false, error: 'Имя минимум 3 символа' };
        }
        if (password.length < 3) {
            return { success: false, error: 'Пароль минимум 3 символа' };
        }

        const salt = bcrypt.genSaltSync(10);
        const hashedPassword = bcrypt.hashSync(password, salt);

        this.users[username] = {
            password: hashedPassword,
            displayName: displayName || username,
            avatar: '',
            status: 'online',
            friends: [],
            groups: [],
            channels: ['general'],
            createdAt: new Date().toISOString(),
            lastSeen: new Date().toISOString()
        };

        saveData(data);
        return { success: true };
    }

    login(username, password) {
        if (!this.users[username]) {
            return { success: false, error: 'Пользователь не найден' };
        }
        
        const isValid = bcrypt.compareSync(password, this.users[username].password);
        if (!isValid) {
            return { success: false, error: 'Неверный пароль' };
        }

        this.users[username].lastSeen = new Date().toISOString();
        this.users[username].status = 'online';
        saveData(data);
        
        return { success: true, user: this.getUserData(username) };
    }

    getUserData(username) {
        if (this.users[username]) {
            const { password, ...userData } = this.users[username];
            return userData;
        }
        return null;
    }

    updateUser(username, updates) {
        if (this.users[username]) {
            if (updates.password) {
                const salt = bcrypt.genSaltSync(10);
                updates.password = bcrypt.hashSync(updates.password, salt);
            }
            this.users[username] = { ...this.users[username], ...updates };
            saveData(data);
            return true;
        }
        return false;
    }

    addFriend(username, friend) {
        if (!this.users[username] || !this.users[friend]) return false;
        if (username === friend) return false;
        if (!this.users[username].friends.includes(friend)) {
            this.users[username].friends.push(friend);
            saveData(data);
            return true;
        }
        return false;
    }

    removeFriend(username, friend) {
        if (this.users[username]) {
            const index = this.users[username].friends.indexOf(friend);
            if (index > -1) {
                this.users[username].friends.splice(index, 1);
                saveData(data);
                return true;
            }
        }
        return false;
    }

    getFriends(username) {
        return this.users[username]?.friends || [];
    }

    createGroup(username, groupName) {
        if (!this.users[username]) return false;
        if (!this.users[username].groups) {
            this.users[username].groups = [];
        }
        if (this.users[username].groups.includes(groupName)) return false;
        
        this.users[username].groups.push(groupName);
        
        data.groups[groupName] = {
            name: groupName,
            creator: username,
            members: [username],
            createdAt: new Date().toISOString()
        };
        
        saveData(data);
        return true;
    }

    deleteGroup(username, groupName) {
        if (!data.groups[groupName]) return false;
        if (data.groups[groupName].creator !== username) return false;
        
        const user = this.users[username];
        const index = user.groups.indexOf(groupName);
        if (index > -1) {
            user.groups.splice(index, 1);
        }
        
        delete data.groups[groupName];
        saveData(data);
        return true;
    }

    addMemberToGroup(groupName, member) {
        if (!data.groups[groupName] || !this.users[member]) return false;
        if (data.groups[groupName].members.includes(member)) return false;
        
        data.groups[groupName].members.push(member);
        saveData(data);
        return true;
    }

    removeMemberFromGroup(groupName, member) {
        if (!data.groups[groupName]) return false;
        const index = data.groups[groupName].members.indexOf(member);
        if (index > -1) {
            data.groups[groupName].members.splice(index, 1);
            saveData(data);
            return true;
        }
        return false;
    }

    getGroupMembers(groupName) {
        return data.groups[groupName]?.members || [];
    }

    getGroups(username) {
        return this.users[username]?.groups || [];
    }

    createChannel(username, channelName) {
        if (!this.users[username]) return false;
        if (!this.users[username].channels) {
            this.users[username].channels = ['general'];
        }
        if (this.users[username].channels.includes(channelName)) return false;
        
        this.users[username].channels.push(channelName);
        
        if (!data.channels) data.channels = {};
        data.channels[channelName] = {
            name: channelName,
            creator: username,
            subscribers: [username],
            createdAt: new Date().toISOString()
        };
        
        saveData(data);
        return true;
    }

    subscribeToChannel(username, channelName) {
        if (!this.users[username] || !data.channels[channelName]) return false;
        if (!data.channels[channelName].subscribers) {
            data.channels[channelName].subscribers = [];
        }
        if (data.channels[channelName].subscribers.includes(username)) return false;
        
        data.channels[channelName].subscribers.push(username);
        if (!this.users[username].channels) {
            this.users[username].channels = [];
        }
        if (!this.users[username].channels.includes(channelName)) {
            this.users[username].channels.push(channelName);
        }
        saveData(data);
        return true;
    }

    getChannels(username) {
        return this.users[username]?.channels || [];
    }

    getChannelSubscribers(channelName) {
        return data.channels[channelName]?.subscribers || [];
    }

    getAllUsers() {
        const users = [];
        for (const [username, userData] of Object.entries(this.users)) {
            if (!userData.isGroup) {
                users.push({
                    username,
                    displayName: userData.displayName || username,
                    avatar: userData.avatar || '',
                    status: userData.status || 'offline'
                });
            }
        }
        return users;
    }

    searchUsers(query) {
        const results = [];
        const lowerQuery = query.toLowerCase();
        for (const [username, userData] of Object.entries(this.users)) {
            if (!userData.isGroup) {
                const displayName = userData.displayName || username;
                if (username.toLowerCase().includes(lowerQuery) ||
                    displayName.toLowerCase().includes(lowerQuery)) {
                    results.push({
                        username,
                        displayName: displayName,
                        avatar: userData.avatar || '',
                        status: userData.status || 'offline'
                    });
                }
            }
        }
        return results;
    }

    updateStatus(username, status) {
        if (this.users[username]) {
            this.users[username].status = status;
            this.users[username].lastSeen = new Date().toISOString();
            saveData(data);
            return true;
        }
        return false;
    }

    getOnlineUsers() {
        const online = [];
        for (const [username, userData] of Object.entries(this.users)) {
            if (userData.status === 'online' && !userData.isGroup) {
                online.push(username);
            }
        }
        return online;
    }

    getAllUsersWithStatus() {
        const users = [];
        for (const [username, userData] of Object.entries(this.users)) {
            if (!userData.isGroup) {
                users.push({
                    username,
                    displayName: userData.displayName || username,
                    avatar: userData.avatar || '',
                    status: userData.status || 'offline'
                });
            }
        }
        return users;
    }
}

class MessageManager {
    constructor() {
        this.messages = data.messages;
    }

    sendMessage(chatId, from, text, chatType = 'private') {
        if (!this.messages[chatId]) {
            this.messages[chatId] = [];
        }
        const message = {
            id: Date.now().toString(36) + Math.random().toString(36).substr(2, 5),
            from: from,
            text: text,
            time: new Date().toISOString(),
            timestamp: Date.now(),
            chatType: chatType
        };
        this.messages[chatId].push(message);
        
        if (this.messages[chatId].length > 500) {
            this.messages[chatId] = this.messages[chatId].slice(-500);
        }
        
        saveData(data);
        return message;
    }

    getMessages(chatId, limit = 50) {
        const messages = this.messages[chatId] || [];
        return messages.slice(-limit);
    }

    getChatId(friend, currentUser) {
        const users = [currentUser, friend].sort();
        return `private_${users[0]}_${users[1]}`;
    }

    getGroupChatId(groupName) {
        return `group_${groupName}`;
    }

    getChannelId(channelName) {
        return `channel_${channelName}`;
    }

    deleteMessage(chatId, messageId) {
        if (this.messages[chatId]) {
            const index = this.messages[chatId].findIndex(m => m.id === messageId);
            if (index > -1) {
                this.messages[chatId].splice(index, 1);
                saveData(data);
                return true;
            }
        }
        return false;
    }

    clearChat(chatId) {
        if (this.messages[chatId]) {
            this.messages[chatId] = [];
            saveData(data);
            return true;
        }
        return false;
    }
}

const userManager = new UserManager();
const messageManager = new MessageManager();

// ========== API Routes ==========

// Регистрация
app.post('/api/register', (req, res) => {
    const { username, password, displayName } = req.body;
    const result = userManager.register(username, password, displayName);
    res.json(result);
});

// Вход
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    const result = userManager.login(username, password);
    res.json(result);
});

// Получить данные пользователя
app.get('/api/user/:username', (req, res) => {
    const userData = userManager.getUserData(req.params.username);
    if (userData) {
        res.json({ success: true, user: userData });
    } else {
        res.json({ success: false, error: 'Пользователь не найден' });
    }
});

// Обновить пользователя
app.post('/api/user/update', (req, res) => {
    const { username, updates } = req.body;
    const result = userManager.updateUser(username, updates);
    res.json({ success: result });
});

// Друзья
app.get('/api/friends/:username', (req, res) => {
    const friends = userManager.getFriends(req.params.username);
    const friendsData = friends.map(f => {
        const userData = userManager.getUserData(f);
        return {
            username: f,
            displayName: userData?.displayName || f,
            avatar: userData?.avatar || '',
            status: userData?.status || 'offline'
        };
    });
    res.json({ success: true, friends: friendsData });
});

app.post('/api/friends/add', (req, res) => {
    const { username, friend } = req.body;
    const result = userManager.addFriend(username, friend);
    res.json({ success: result });
});

app.post('/api/friends/remove', (req, res) => {
    const { username, friend } = req.body;
    const result = userManager.removeFriend(username, friend);
    res.json({ success: result });
});

// Группы
app.get('/api/groups/:username', (req, res) => {
    const groups = userManager.getGroups(req.params.username);
    const groupsData = groups.map(g => {
        const members = userManager.getGroupMembers(g);
        return {
            name: g,
            members: members,
            membersCount: members.length,
            creator: data.groups[g]?.creator
        };
    });
    res.json({ success: true, groups: groupsData });
});

app.post('/api/groups/create', (req, res) => {
    const { username, groupName } = req.body;
    const result = userManager.createGroup(username, groupName);
    res.json({ success: result });
});

app.post('/api/groups/delete', (req, res) => {
    const { username, groupName } = req.body;
    const result = userManager.deleteGroup(username, groupName);
    res.json({ success: result });
});

app.get('/api/groups/:groupName/members', (req, res) => {
    const members = userManager.getGroupMembers(req.params.groupName);
    const membersData = members.map(m => {
        const userData = userManager.getUserData(m);
        return {
            username: m,
            displayName: userData?.displayName || m,
            avatar: userData?.avatar || '',
            status: userData?.status || 'offline'
        };
    });
    res.json({ success: true, members: membersData });
});

app.post('/api/groups/members/add', (req, res) => {
    const { groupName, member } = req.body;
    const result = userManager.addMemberToGroup(groupName, member);
    res.json({ success: result });
});

app.post('/api/groups/members/remove', (req, res) => {
    const { groupName, member } = req.body;
    const result = userManager.removeMemberFromGroup(groupName, member);
    res.json({ success: result });
});

// Каналы
app.get('/api/channels/:username', (req, res) => {
    const channels = userManager.getChannels(req.params.username);
    const channelsData = channels.map(c => {
        const subscribers = userManager.getChannelSubscribers(c);
        return {
            name: c,
            subscribersCount: subscribers.length,
            creator: data.channels[c]?.creator
        };
    });
    res.json({ success: true, channels: channelsData });
});

app.post('/api/channels/create', (req, res) => {
    const { username, channelName } = req.body;
    const result = userManager.createChannel(username, channelName);
    res.json({ success: result });
});

app.get('/api/channels/:channelName/subscribers', (req, res) => {
    const subscribers = userManager.getChannelSubscribers(req.params.channelName);
    const subscribersData = subscribers.map(s => {
        const userData = userManager.getUserData(s);
        return {
            username: s,
            displayName: userData?.displayName || s,
            avatar: userData?.avatar || '',
            status: userData?.status || 'offline'
        };
    });
    res.json({ success: true, subscribers: subscribersData });
});

app.post('/api/channels/subscribe', (req, res) => {
    const { username, channelName } = req.body;
    const result = userManager.subscribeToChannel(username, channelName);
    res.json({ success: result });
});

// Сообщения
app.get('/api/messages/:chatId', (req, res) => {
    const limit = parseInt(req.query.limit) || 50;
    const messages = messageManager.getMessages(req.params.chatId, limit);
    res.json({ success: true, messages });
});

app.post('/api/messages/send', (req, res) => {
    const { chatId, from, text, chatType } = req.body;
    const message = messageManager.sendMessage(chatId, from, text, chatType);
    res.json({ success: true, message });
});

// Поиск пользователей
app.get('/api/search', (req, res) => {
    const query = req.query.q || '';
    const results = userManager.searchUsers(query);
    res.json({ success: true, results });
});

// Онлайн пользователи
app.get('/api/online', (req, res) => {
    const online = userManager.getOnlineUsers();
    res.json({ success: true, online });
});

// Все пользователи
app.get('/api/users', (req, res) => {
    const users = userManager.getAllUsersWithStatus();
    res.json({ success: true, users });
});

// ========== WebSocket ==========
const clients = new Map();

wss.on('connection', (ws) => {
    let username = null;

    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);
            
            switch (data.type) {
                case 'auth':
                    username = data.username;
                    clients.set(username, ws);
                    ws.username = username;
                    
                    userManager.updateStatus(username, 'online');
                    
                    broadcast({
                        type: 'user_online',
                        username: username,
                        status: 'online'
                    });
                    
                    const onlineUsers = userManager.getOnlineUsers();
                    ws.send(JSON.stringify({
                        type: 'online_users',
                        users: onlineUsers
                    }));
                    break;

                case 'message':
                    const { chatId, from, text, chatType } = data;
                    const message = messageManager.sendMessage(chatId, from, text, chatType);
                    
                    broadcast({
                        type: 'new_message',
                        chatId: chatId,
                        message: message
                    });
                    
                    ws.send(JSON.stringify({
                        type: 'message_sent',
                        chatId: chatId,
                        message: message
                    }));
                    break;

                case 'typing':
                    broadcast({
                        type: 'typing',
                        from: data.from,
                        to: data.to,
                        chatId: data.chatId
                    });
                    break;

                case 'status':
                    userManager.updateStatus(data.username, data.status);
                    broadcast({
                        type: 'status_change',
                        username: data.username,
                        status: data.status
                    });
                    break;

                case 'call':
                    const callData = {
                        type: 'call',
                        from: data.from,
                        to: data.to,
                        callType: data.callType,
                        action: data.action,
                        offer: data.offer,
                        answer: data.answer,
                        ice: data.ice
                    };
                    
                    if (data.to === 'group') {
                        const members = userManager.getGroupMembers(data.groupName);
                        members.forEach(member => {
                            if (member !== data.from) {
                                const wsClient = clients.get(member);
                                if (wsClient && wsClient.readyState === WebSocket.OPEN) {
                                    wsClient.send(JSON.stringify({
                                        ...callData,
                                        groupName: data.groupName
                                    }));
                                }
                            }
                        });
                    } else {
                        const targetWs = clients.get(data.to);
                        if (targetWs && targetWs.readyState === WebSocket.OPEN) {
                            targetWs.send(JSON.stringify(callData));
                        }
                    }
                    break;

                case 'ping':
                    ws.send(JSON.stringify({ type: 'pong' }));
                    break;
            }
        } catch (error) {
            console.error('WebSocket error:', error);
        }
    });

    ws.on('close', () => {
        if (username) {
            userManager.updateStatus(username, 'offline');
            clients.delete(username);
            broadcast({
                type: 'user_offline',
                username: username
            });
        }
    });
});

function broadcast(data) {
    const message = JSON.stringify(data);
    clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(message);
        }
    });
}

// ========== Запуск сервера ==========
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`\n🚀 Global Messenger запущен!`);
    console.log(`📱 Откройте: http://localhost:${PORT}`);
    console.log(`📊 WebSocket: ws://localhost:${PORT}`);
    console.log(`\n👤 Тестовые пользователи:`);
    console.log(`   User_1 / 123`);
    console.log(`   User_2 / 123`);
    console.log(`   User_3 / 123`);
    console.log(`\n💡 Зарегистрируйте своего пользователя!\n`);
});
