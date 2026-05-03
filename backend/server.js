const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 4000;

// 中间件配置
app.use(cors());
app.use(bodyParser.json());

// 根路由
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    service: 'smart-home-api',
    timestamp: Date.now()
  });
});

// 数据文件路径
const ROOMS_DATA_PATH = path.join(__dirname, 'data', 'rooms.json');
const ELECTRICITY_DATA_PATH = path.join(__dirname, 'data', 'electricity.json');
const TIMERS_DATA_PATH = path.join(__dirname, 'data', 'timers.json');
const SECURITY_DATA_PATH = path.join(__dirname, 'data', 'security.json');

// 定时任务轮询间隔（毫秒）
const TIMER_CHECK_INTERVAL = 1000;

// ============================================
// 安防监控模块
// ============================================

// 安防状态
let securityState = {
  isArmed: false,
  armedAt: null,
  disarmedAt: null,
  armingCountdown: 0,
  isAlarmActive: false,
  alarmTriggeredAt: null,
  alarmTriggeredBy: null,
  sensors: [],
  alarmRecords: []
};

// 布防倒计时定时器
let armingTimer = null;

/**
 * 初始化安防状态
 */
function initSecurityState() {
  try {
    const data = readJsonFile(SECURITY_DATA_PATH);
    
    securityState.isArmed = data.isArmed || false;
    securityState.armedAt = data.armedAt || null;
    securityState.disarmedAt = data.disarmedAt || null;
    securityState.sensors = data.sensors || [];
    securityState.alarmRecords = data.alarmRecords || [];
    securityState.isAlarmActive = false;
    securityState.alarmTriggeredAt = null;
    securityState.alarmTriggeredBy = null;
    securityState.armingCountdown = 0;
    
    console.log('[安防模块] 状态已初始化，布防状态:', securityState.isArmed);
    console.log('[安防模块] 传感器数量:', securityState.sensors.length);
  } catch (error) {
    console.error('[安防模块] 初始化失败:', error.message);
  }
}

/**
 * 保存安防状态到文件
 */
function saveSecurityState() {
  try {
    const data = {
      isArmed: securityState.isArmed,
      armedAt: securityState.armedAt,
      disarmedAt: securityState.disarmedAt,
      sensors: securityState.sensors,
      alarmRecords: securityState.alarmRecords
    };
    
    writeJsonFile(SECURITY_DATA_PATH, data);
    console.log('[安防模块] 状态已保存');
  } catch (error) {
    console.error('[安防模块] 保存状态失败:', error.message);
  }
}

/**
 * 添加报警记录
 * @param {string} deviceId 设备ID
 * @param {string} deviceName 设备名称
 * @param {string} message 消息
 */
function addAlarmRecord(deviceId, deviceName, message) {
  const now = Date.now();
  const date = new Date(now);
  const timeStr = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  
  const record = {
    id: `alarm-${now}`,
    deviceId: deviceId,
    deviceName: deviceName,
    message: message,
    timestamp: now,
    timeStr: timeStr
  };
  
  securityState.alarmRecords.unshift(record);
  
  // 最多保留100条记录
  if (securityState.alarmRecords.length > 100) {
    securityState.alarmRecords = securityState.alarmRecords.slice(0, 100);
  }
  
  saveSecurityState();
  
  console.log(`[安防模块] 添加报警记录: ${message}`);
}

/**
 * 布防
 */
function armSecurity() {
  if (securityState.isArmed) {
    return { success: false, message: '系统已处于布防状态' };
  }
  
  // 清除可能存在的倒计时
  if (armingTimer) {
    clearInterval(armingTimer);
    armingTimer = null;
  }
  
  // 开始30秒倒计时
  securityState.armingCountdown = 30;
  
  armingTimer = setInterval(() => {
    securityState.armingCountdown--;
    console.log(`[安防模块] 布防倒计时: ${securityState.armingCountdown}秒`);
    
    if (securityState.armingCountdown <= 0) {
      clearInterval(armingTimer);
      armingTimer = null;
      
      // 倒计时结束，正式布防
      securityState.isArmed = true;
      securityState.armedAt = Date.now();
      securityState.armingCountdown = 0;
      
      // 重置所有传感器触发状态
      for (const sensor of securityState.sensors) {
        sensor.triggered = false;
      }
      
      saveSecurityState();
      console.log('[安防模块] 系统已布防');
    }
  }, 1000);
  
  return {
    success: true,
    message: '布防倒计时开始，30秒后系统将正式布防',
    countdown: 30
  };
}

/**
 * 撤防
 */
function disarmSecurity() {
  // 清除倒计时
  if (armingTimer) {
    clearInterval(armingTimer);
    armingTimer = null;
  }
  
  securityState.isArmed = false;
  securityState.disarmedAt = Date.now();
  securityState.armingCountdown = 0;
  securityState.isAlarmActive = false;
  securityState.alarmTriggeredAt = null;
  securityState.alarmTriggeredBy = null;
  
  // 重置所有传感器触发状态
  for (const sensor of securityState.sensors) {
    sensor.triggered = false;
  }
  
  saveSecurityState();
  
  console.log('[安防模块] 系统已撤防');
  
  return {
    success: true,
    message: '系统已撤防'
  };
}

/**
 * 模拟传感器触发
 * @param {string} deviceId 设备ID
 */
function simulateSensorTrigger(deviceId) {
  const sensor = securityState.sensors.find(s => s.id === deviceId);
  
  if (!sensor) {
    return { success: false, message: '未找到指定传感器' };
  }
  
  // 更新传感器状态
  sensor.triggered = true;
  sensor.lastTriggeredAt = Date.now();
  
  console.log(`[安防模块] 传感器触发: ${sensor.name}`);
  
  // 如果系统已布防，任意传感器触发都触发报警（包括摄像头）
  if (securityState.isArmed) {
    securityState.isAlarmActive = true;
    securityState.alarmTriggeredAt = Date.now();
    securityState.alarmTriggeredBy = {
      id: sensor.id,
      name: sensor.name,
      type: sensor.type
    };
    
    // 添加报警记录
    let message = '';
    if (sensor.type === 'door_sensor') {
      message = `${sensor.name}打开`;
    } else if (sensor.type === 'window_sensor') {
      message = `${sensor.name}打开`;
    } else if (sensor.type === 'motion_sensor') {
      message = '人体感应触发';
    } else if (sensor.type === 'camera') {
      message = `${sensor.name}检测到移动`;
    }
    
    addAlarmRecord(sensor.id, sensor.name, message);
    
    console.log(`[安防模块] 报警触发! 设备: ${sensor.name}`);
  }
  
  saveSecurityState();
  
  return {
    success: true,
    message: `传感器"${sensor.name}"已触发`,
    sensor: sensor,
    alarmTriggered: securityState.isAlarmActive
  };
}

/**
 * 获取安防状态
 */
function getSecurityStatus() {
  return {
    isArmed: securityState.isArmed,
    armedAt: securityState.armedAt,
    disarmedAt: securityState.disarmedAt,
    armingCountdown: securityState.armingCountdown,
    isAlarmActive: securityState.isAlarmActive,
    alarmTriggeredAt: securityState.alarmTriggeredAt,
    alarmTriggeredBy: securityState.alarmTriggeredBy,
    sensors: securityState.sensors,
    alarmRecords: securityState.alarmRecords
  };
}

/**
 * 解除报警
 */
function dismissAlarm() {
  if (!securityState.isAlarmActive) {
    return { success: false, message: '当前没有活跃的报警' };
  }
  
  securityState.isAlarmActive = false;
  securityState.alarmTriggeredAt = null;
  securityState.alarmTriggeredBy = null;
  
  // 重置所有传感器触发状态
  for (const sensor of securityState.sensors) {
    sensor.triggered = false;
  }
  
  saveSecurityState();
  
  console.log('[安防模块] 报警已解除');
  
  return {
    success: true,
    message: '报警已解除'
  };
}

// 已执行的定时任务（用于去重，防止同一分钟内多次执行）
const executedTimers = new Map();

// ============================================
// 设备状态管理 - 心跳机制
// ============================================

// 心跳间隔（毫秒）
const HEARTBEAT_INTERVAL = 5000;
// 最大失败次数 - 连续3次无响应标记离线
const MAX_FAILURES = 3;

// 设备状态存储
const deviceStatusMap = new Map();
// 模拟离线的设备ID集合
const simulatedOfflineDevices = new Set();
// 操作日志存储
const operationLogs = [];
// 最大日志数量
const MAX_LOGS = 100;

/**
 * 初始化设备状态
 */
function initDeviceStatus() {
  try {
    const data = readJsonFile(ROOMS_DATA_PATH);
    
    for (const room of data.rooms) {
      for (const device of room.devices) {
        // 初始化每个设备的状态
        deviceStatusMap.set(device.id, {
          online: true,
          consecutiveFailures: 0,
          lastSeen: Date.now(),
          offlineSince: null,
          roomId: room.id,
          roomName: room.name,
          deviceName: device.name,
          deviceType: device.type
        });
      }
    }
    
    console.log('[心跳机制] 设备状态已初始化，共 ' + deviceStatusMap.size + ' 个设备');
  } catch (error) {
    console.error('[心跳机制] 初始化设备状态失败:', error.message);
  }
}

/**
 * 添加操作日志
 * @param {string} type - 日志类型：'online' 上线, 'offline' 离线
 * @param {string} deviceId - 设备ID
 * @param {string} deviceName - 设备名称
 * @param {string} roomName - 房间名称
 */
function addOperationLog(type, deviceId, deviceName, roomName) {
  const log = {
    id: Date.now(),
    type: type,
    deviceId: deviceId,
    deviceName: deviceName,
    roomName: roomName,
    timestamp: Date.now(),
    message: type === 'online' 
      ? `设备"${deviceName}"已上线` 
      : `设备"${deviceName}"已离线`
  };
  
  operationLogs.unshift(log);
  
  // 限制日志数量
  if (operationLogs.length > MAX_LOGS) {
    operationLogs.pop();
  }
  
  console.log(`[操作日志] ${log.message}`);
}

/**
 * 模拟设备心跳检测
 * 对于真实设备，这应该是实际的网络请求
 * 这里我们模拟：如果设备在 simulatedOfflineDevices 中，则心跳失败
 */
function simulateDeviceHeartbeat(deviceId) {
  // 如果设备被模拟离线，返回失败
  if (simulatedOfflineDevices.has(deviceId)) {
    return false;
  }
  
  // 正常情况返回成功（真实设备这里应该是实际的网络请求）
  return true;
}

/**
 * 执行一次心跳检查
 */
function performHeartbeatCheck() {
  console.log('[心跳机制] 开始心跳检查...');
  
  for (const [deviceId, status] of deviceStatusMap) {
    const heartbeatSuccess = simulateDeviceHeartbeat(deviceId);
    
    if (heartbeatSuccess) {
      // 心跳成功
      const wasOffline = !status.online;
      status.online = true;
      status.consecutiveFailures = 0;
      status.lastSeen = Date.now();
      
      // 如果之前是离线状态，现在恢复在线，记录日志
      if (wasOffline) {
        addOperationLog('online', deviceId, status.deviceName, status.roomName);
        status.offlineSince = null;
      }
    } else {
      // 心跳失败
      status.consecutiveFailures++;
      console.log(`[心跳机制] 设备 ${deviceId} 心跳失败，连续失败次数: ${status.consecutiveFailures}`);
      
      // 连续3次失败标记为离线
      if (status.consecutiveFailures >= MAX_FAILURES && status.online) {
        status.online = false;
        status.offlineSince = Date.now();
        addOperationLog('offline', deviceId, status.deviceName, status.roomName);
        console.log(`[心跳机制] 设备 ${deviceId} 已标记为离线`);
      }
    }
  }
}

/**
 * 获取设备在线时长（如果离线则返回离线时长）
 * @param {string} deviceId 设备ID
 * @returns {object} 包含时长信息的对象
 */
function getDeviceDuration(deviceId) {
  const status = deviceStatusMap.get(deviceId);
  if (!status) return { type: 'unknown', duration: 0, formatted: '未知' };
  
  const now = Date.now();
  
  if (status.online) {
    // 在线状态：显示在线时长
    const duration = now - status.lastSeen;
    return {
      type: 'online',
      duration: duration,
      formatted: formatDuration(duration)
    };
  } else {
    // 离线状态：显示离线时长
    const duration = status.offlineSince ? (now - status.offlineSince) : 0;
    return {
      type: 'offline',
      duration: duration,
      formatted: formatDuration(duration)
    };
  }
}

/**
 * 格式化时长
 * @param {number} ms 毫秒数
 * @returns {string} 格式化后的字符串
 */
function formatDuration(ms) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  
  if (days > 0) return `${days}天${hours % 24}小时`;
  if (hours > 0) return `${hours}小时${minutes % 60}分钟`;
  if (minutes > 0) return `${minutes}分钟${seconds % 60}秒`;
  return `${seconds}秒`;
}

/**
 * 手动模拟设备离线/恢复
 * @param {string} deviceId 设备ID
 * @param {boolean} simulateOffline 是否模拟离线
 */
function simulateDeviceStatus(deviceId, simulateOffline) {
  const status = deviceStatusMap.get(deviceId);
  if (!status) return false;
  
  if (simulateOffline) {
    // 模拟离线：添加到模拟离线集合，并立即标记为离线
    simulatedOfflineDevices.add(deviceId);
    
    // 立即标记为离线（手动模拟不需要等待连续失败）
    if (status.online) {
      status.online = false;
      status.offlineSince = Date.now();
      addOperationLog('offline', deviceId, status.deviceName, status.roomName);
      console.log(`[模拟离线] 设备 ${deviceId} 已标记为离线`);
    }
  } else {
    // 恢复：从模拟离线集合中移除，并立即恢复在线
    simulatedOfflineDevices.delete(deviceId);
    
    // 立即恢复在线
    if (!status.online) {
      status.online = true;
      status.consecutiveFailures = 0;
      status.lastSeen = Date.now();
      status.offlineSince = null;
      addOperationLog('online', deviceId, status.deviceName, status.roomName);
      console.log(`[模拟恢复] 设备 ${deviceId} 已恢复在线`);
    }
  }
  
  return true;
}

/**
 * 获取所有设备状态
 * @returns {Array} 设备状态列表
 */
function getAllDevicesStatus() {
  const result = [];
  
  for (const [deviceId, status] of deviceStatusMap) {
    const duration = getDeviceDuration(deviceId);
    result.push({
      id: deviceId,
      name: status.deviceName,
      type: status.deviceType,
      roomId: status.roomId,
      roomName: status.roomName,
      online: status.online,
      consecutiveFailures: status.consecutiveFailures,
      lastSeen: status.lastSeen,
      offlineSince: status.offlineSince,
      duration: duration
    });
  }
  
  return result;
}

/**
 * 获取离线设备列表
 * @returns {Array} 离线设备列表
 */
function getOfflineDevices() {
  return getAllDevicesStatus().filter(d => !d.online);
}

/**
 * 读取JSON文件
 * @param {string} filePath 文件路径
 * @returns {object} 解析后的JSON对象
 */
function readJsonFile(filePath) {
  const data = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(data);
}

/**
 * 写入JSON文件
 * @param {string} filePath 文件路径
 * @param {object} data 要写入的数据
 */
function writeJsonFile(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

/**
 * GET /api/rooms
 * 返回所有房间及设备状态
 */
app.get('/api/rooms', (req, res) => {
  try {
    const data = readJsonFile(ROOMS_DATA_PATH);
    res.json({
      success: true,
      data: {
        rooms: data.rooms,
        scenes: data.scenes
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '读取房间数据失败',
      error: error.message
    });
  }
});

/**
 * POST /api/device/:id/control
 * 控制单个设备
 * 请求体示例：
 * {
 *   "status": true,           // 灯光、空调：开关状态
 *   "brightness": 80,         // 灯光：亮度 0-100
 *   "temperature": 24,        // 空调：温度 16-30
 *   "mode": "cool",           // 空调：模式 cool/heat/fan/dry
 *   "position": 50            // 窗帘：位置 0-100（0=全开，100=全关）
 * }
 */
app.post('/api/device/:id/control', (req, res) => {
  try {
    const deviceId = req.params.id;
    const controlData = req.body;
    
    const data = readJsonFile(ROOMS_DATA_PATH);
    let deviceFound = false;
    let updatedDevice = null;
    
    // 遍历所有房间查找设备
    for (const room of data.rooms) {
      for (const device of room.devices) {
        if (device.id === deviceId) {
          deviceFound = true;
          
          // 根据设备类型更新对应属性
          if (device.type === 'light') {
            if (controlData.status !== undefined) {
              device.status = controlData.status;
            }
            if (controlData.brightness !== undefined) {
              device.brightness = Math.max(0, Math.min(100, controlData.brightness));
            }
          } else if (device.type === 'ac') {
            if (controlData.status !== undefined) {
              device.status = controlData.status;
            }
            if (controlData.temperature !== undefined) {
              device.temperature = Math.max(16, Math.min(30, controlData.temperature));
            }
            if (controlData.mode !== undefined) {
              const validModes = ['cool', 'heat', 'fan', 'dry'];
              if (validModes.includes(controlData.mode)) {
                device.mode = controlData.mode;
              }
            }
          } else if (device.type === 'curtain') {
            if (controlData.position !== undefined) {
              device.position = Math.max(0, Math.min(100, controlData.position));
            }
          }
          
          updatedDevice = { ...device };
          break;
        }
      }
      if (deviceFound) break;
    }
    
    if (!deviceFound) {
      return res.status(404).json({
        success: false,
        message: '未找到指定设备'
      });
    }
    
    // 保存更新后的数据
    writeJsonFile(ROOMS_DATA_PATH, data);
    
    res.json({
      success: true,
      message: '设备控制成功',
      data: updatedDevice
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '设备控制失败',
      error: error.message
    });
  }
});

/**
 * POST /api/scene/:id
 * 执行场景
 * 请求体示例：
 * {
 *   "roomId": "living-room"  // 要执行场景的房间ID（预设场景使用）
 * }
 */
app.post('/api/scene/:id', (req, res) => {
  try {
    const sceneId = req.params.id;
    const { roomId } = req.body;
    
    const data = readJsonFile(ROOMS_DATA_PATH);
    
    // 查找场景
    const scene = data.scenes.find(s => s.id === sceneId);
    if (!scene) {
      return res.status(404).json({
        success: false,
        message: '未找到指定场景'
      });
    }
    
    // 确定实际使用的房间ID
    // 自定义场景使用 scene.roomId，预设场景使用请求参数 roomId
    const actualRoomId = scene.isCustom ? scene.roomId : roomId;
    
    if (!actualRoomId) {
      return res.status(400).json({
        success: false,
        message: '缺少房间ID参数'
      });
    }
    
    // 查找房间
    const room = data.rooms.find(r => r.id === actualRoomId);
    if (!room) {
      return res.status(404).json({
        success: false,
        message: '未找到指定房间'
      });
    }
    
    const updatedDevices = [];
    
    // 执行场景动作
    for (const action of scene.actions) {
      let targetDevices = [];
      
      // 自定义场景通过 deviceId 定位设备，预设场景通过 deviceType 定位
      if (scene.isCustom && action.deviceId) {
        const device = room.devices.find(d => d.id === action.deviceId);
        if (device) {
          targetDevices = [device];
        }
      } else {
        // 预设场景：按类型查找所有设备
        targetDevices = room.devices.filter(d => d.type === action.deviceType);
      }
      
      for (const device of targetDevices) {
        if (device.type === 'light') {
          if (action.status !== undefined) {
            device.status = action.status;
          }
          if (action.brightness !== undefined) {
            device.brightness = Math.max(0, Math.min(100, action.brightness));
          }
        } else if (device.type === 'ac') {
          if (action.status !== undefined) {
            device.status = action.status;
          }
          if (action.temperature !== undefined) {
            device.temperature = Math.max(16, Math.min(30, action.temperature));
          }
          if (action.mode !== undefined) {
            const validModes = ['cool', 'heat', 'fan', 'dry'];
            if (validModes.includes(action.mode)) {
              device.mode = action.mode;
            }
          }
        } else if (device.type === 'curtain') {
          if (action.position !== undefined) {
            device.position = Math.max(0, Math.min(100, action.position));
          }
        }
        
        updatedDevices.push({ ...device });
      }
    }
    
    // 保存更新后的数据
    writeJsonFile(ROOMS_DATA_PATH, data);
    
    res.json({
      success: true,
      message: `场景"${scene.name}"执行成功`,
      data: {
        scene: scene,
        updatedDevices: updatedDevices
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '场景执行失败',
      error: error.message
    });
  }
});

/**
 * GET /api/electricity
 * 获取近7天用电量数据
 */
app.get('/api/electricity', (req, res) => {
  try {
    const data = readJsonFile(ELECTRICITY_DATA_PATH);
    res.json({
      success: true,
      data: data.data
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '读取用电量数据失败',
      error: error.message
    });
  }
});

/**
 * POST /api/scenes
 * 创建自定义场景
 * 请求体示例：
 * {
 *   "name": "电影模式",
 *   "roomId": "living-room",
 *   "actions": [
 *     { "deviceId": "light-living-1", "deviceType": "light", "status": false, "brightness": 0 },
 *     { "deviceId": "curtain-living-1", "deviceType": "curtain", "position": 100 }
 *   ]
 * }
 */
app.post('/api/scenes', (req, res) => {
  try {
    const { name, roomId, actions } = req.body;
    
    if (!name || !roomId || !actions) {
      return res.status(400).json({
        success: false,
        message: '缺少必要参数：name、roomId 或 actions'
      });
    }

    const data = readJsonFile(ROOMS_DATA_PATH);
    
    // 生成唯一ID
    const sceneId = `custom-${Date.now()}`;
    
    const newScene = {
      id: sceneId,
      name: name,
      roomId: roomId,
      isCustom: true,
      actions: actions
    };

    data.scenes.push(newScene);
    writeJsonFile(ROOMS_DATA_PATH, data);

    res.json({
      success: true,
      message: '场景创建成功',
      data: newScene
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '创建场景失败',
      error: error.message
    });
  }
});

/**
 * PUT /api/scenes/:id
 * 更新自定义场景
 * 请求体示例：
 * {
 *   "name": "新场景名",
 *   "roomId": "living-room",
 *   "actions": [...]
 * }
 */
app.put('/api/scenes/:id', (req, res) => {
  try {
    const sceneId = req.params.id;
    const { name, roomId, actions } = req.body;

    const data = readJsonFile(ROOMS_DATA_PATH);
    
    const sceneIndex = data.scenes.findIndex(s => s.id === sceneId);
    if (sceneIndex === -1) {
      return res.status(404).json({
        success: false,
        message: '未找到指定场景'
      });
    }

    const scene = data.scenes[sceneIndex];
    
    if (name) scene.name = name;
    if (roomId) scene.roomId = roomId;
    if (actions) scene.actions = actions;

    writeJsonFile(ROOMS_DATA_PATH, data);

    res.json({
      success: true,
      message: '场景更新成功',
      data: scene
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '更新场景失败',
      error: error.message
    });
  }
});

/**
 * DELETE /api/scenes/:id
 * 删除自定义场景
 */
app.delete('/api/scenes/:id', (req, res) => {
  try {
    const sceneId = req.params.id;

    const data = readJsonFile(ROOMS_DATA_PATH);
    
    const sceneIndex = data.scenes.findIndex(s => s.id === sceneId);
    if (sceneIndex === -1) {
      return res.status(404).json({
        success: false,
        message: '未找到指定场景'
      });
    }

    const scene = data.scenes[sceneIndex];
    if (!scene.isCustom) {
      return res.status(400).json({
        success: false,
        message: '不能删除预设场景'
      });
    }

    data.scenes.splice(sceneIndex, 1);
    writeJsonFile(ROOMS_DATA_PATH, data);

    res.json({
      success: true,
      message: '场景删除成功'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '删除场景失败',
      error: error.message
    });
  }
});

/**
 * GET /api/timers
 * 获取所有定时任务
 */
app.get('/api/timers', (req, res) => {
  try {
    const data = readJsonFile(TIMERS_DATA_PATH);
    res.json({
      success: true,
      data: data.timers
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '读取定时任务失败',
      error: error.message
    });
  }
});

/**
 * POST /api/timers
 * 创建定时任务
 * 请求体示例：
 * {
 *   "name": "早上起床",
 *   "sceneId": "sleep",
 *   "time": "07:00",
 *   "enabled": true,
 *   "days": [0, 1, 2, 3, 4, 5, 6]  // 0=周日, 1-5=周一到周五, 6=周六
 * }
 */
app.post('/api/timers', (req, res) => {
  try {
    const { name, sceneId, time, enabled, days } = req.body;
    
    if (!name || !sceneId || !time) {
      return res.status(400).json({
        success: false,
        message: '缺少必要参数：name、sceneId 或 time'
      });
    }

    const data = readJsonFile(TIMERS_DATA_PATH);
    
    const newTimer = {
      id: `timer-${Date.now()}`,
      name: name,
      sceneId: sceneId,
      time: time,
      enabled: enabled !== false,
      days: days || [0, 1, 2, 3, 4, 5, 6],
      createdAt: new Date().toISOString()
    };

    data.timers.push(newTimer);
    writeJsonFile(TIMERS_DATA_PATH, data);

    console.log(`[定时任务] 创建新任务: ${newTimer.name} - ${newTimer.time}`);

    res.json({
      success: true,
      message: '定时任务创建成功',
      data: newTimer
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '创建定时任务失败',
      error: error.message
    });
  }
});

/**
 * DELETE /api/timers/:id
 * 删除定时任务
 */
app.delete('/api/timers/:id', (req, res) => {
  try {
    const timerId = req.params.id;

    const data = readJsonFile(TIMERS_DATA_PATH);
    
    const timerIndex = data.timers.findIndex(t => t.id === timerId);
    if (timerIndex === -1) {
      return res.status(404).json({
        success: false,
        message: '未找到指定定时任务'
      });
    }

    const deletedTimer = data.timers[timerIndex];
    data.timers.splice(timerIndex, 1);
    writeJsonFile(TIMERS_DATA_PATH, data);

    console.log(`[定时任务] 删除任务: ${deletedTimer.name}`);

    res.json({
      success: true,
      message: '定时任务删除成功'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '删除定时任务失败',
      error: error.message
    });
  }
});

/**
 * GET /api/devices/status
 * 获取所有设备在线状态
 */
app.get('/api/devices/status', (req, res) => {
  try {
    const devicesStatus = getAllDevicesStatus();
    
    res.json({
      success: true,
      data: {
        devices: devicesStatus,
        offlineCount: getOfflineDevices().length,
        totalCount: devicesStatus.length
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取设备状态失败',
      error: error.message
    });
  }
});

/**
 * POST /api/device/:id/simulate
 * 手动切换设备在线/离线状态（用于测试）
 * 请求体示例：
 * {
 *   "simulateOffline": true   // true=模拟离线, false=恢复在线
 * }
 */
app.post('/api/device/:id/simulate', (req, res) => {
  try {
    const deviceId = req.params.id;
    const { simulateOffline } = req.body;
    
    const status = deviceStatusMap.get(deviceId);
    if (!status) {
      return res.status(404).json({
        success: false,
        message: '未找到指定设备'
      });
    }
    
    // 执行模拟状态切换
    simulateDeviceStatus(deviceId, simulateOffline);
    
    // 立即执行一次心跳检查，以便快速看到效果
    performHeartbeatCheck();
    
    // 获取更新后的状态
    const updatedStatus = getAllDevicesStatus().find(d => d.id === deviceId);
    
    res.json({
      success: true,
      message: simulateOffline 
        ? `设备"${status.deviceName}"已模拟离线` 
        : `设备"${status.deviceName}"已恢复在线`,
      data: updatedStatus
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '模拟设备状态失败',
      error: error.message
    });
  }
});

/**
 * GET /api/logs
 * 获取操作日志
 */
app.get('/api/logs', (req, res) => {
  try {
    res.json({
      success: true,
      data: {
        logs: operationLogs,
        total: operationLogs.length
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取操作日志失败',
      error: error.message
    });
  }
});

/**
 * PUT /api/device/:id/position
 * 更新设备坐标位置（使用相对坐标）
 * 请求体示例：
 * {
 *   "x": 0.5,      // 相对X坐标 (0-1)
 *   "y": 0.5       // 相对Y坐标 (0-1)
 * }
 */
app.put('/api/device/:id/position', (req, res) => {
  try {
    const deviceId = req.params.id;
    const { x, y } = req.body;
    
    if (x === undefined || y === undefined) {
      return res.status(400).json({
        success: false,
        message: '缺少必要参数：x 或 y'
      });
    }

    const data = readJsonFile(ROOMS_DATA_PATH);
    let deviceFound = false;
    let updatedDevice = null;
    
    // 遍历所有房间查找设备
    for (const room of data.rooms) {
      for (const device of room.devices) {
        if (device.id === deviceId) {
          deviceFound = true;
          
          // 更新设备相对坐标
          device.relativeX = x;
          device.relativeY = y;
          
          // 移除旧的绝对坐标字段（如果存在）
          delete device.x;
          delete device.y;
          
          updatedDevice = { ...device };
          break;
        }
      }
      if (deviceFound) break;
    }
    
    if (!deviceFound) {
      return res.status(404).json({
        success: false,
        message: '未找到指定设备'
      });
    }
    
    // 保存更新后的数据
    writeJsonFile(ROOMS_DATA_PATH, data);
    
    console.log(`[设备坐标] 更新设备相对位置: ${deviceId} -> (${x}, ${y})`);
    
    res.json({
      success: true,
      message: '设备坐标更新成功',
      data: updatedDevice
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '更新设备坐标失败',
      error: error.message
    });
  }
});

/**
 * 执行场景（内部函数，用于定时任务）
 * @param {string} sceneId 场景ID
 */
async function executeSceneInternal(sceneId) {
  try {
    const data = readJsonFile(ROOMS_DATA_PATH);
    
    const scene = data.scenes.find(s => s.id === sceneId);
    if (!scene) {
      console.error(`[定时任务] 场景不存在: ${sceneId}`);
      return false;
    }

    const actualRoomId = scene.isCustom ? scene.roomId : (data.rooms.length > 0 ? data.rooms[0].id : null);
    
    if (!actualRoomId) {
      console.error(`[定时任务] 没有找到可用的房间`);
      return false;
    }

    const room = data.rooms.find(r => r.id === actualRoomId);
    if (!room) {
      console.error(`[定时任务] 房间不存在: ${actualRoomId}`);
      return false;
    }

    const updatedDevices = [];
    
    for (const action of scene.actions) {
      let targetDevices = [];
      
      if (scene.isCustom && action.deviceId) {
        const device = room.devices.find(d => d.id === action.deviceId);
        if (device) {
          targetDevices = [device];
        }
      } else {
        targetDevices = room.devices.filter(d => d.type === action.deviceType);
      }
      
      for (const device of targetDevices) {
        if (device.type === 'light') {
          if (action.status !== undefined) {
            device.status = action.status;
          }
          if (action.brightness !== undefined) {
            device.brightness = Math.max(0, Math.min(100, action.brightness));
          }
        } else if (device.type === 'ac') {
          if (action.status !== undefined) {
            device.status = action.status;
          }
          if (action.temperature !== undefined) {
            device.temperature = Math.max(16, Math.min(30, action.temperature));
          }
          if (action.mode !== undefined) {
            const validModes = ['cool', 'heat', 'fan', 'dry'];
            if (validModes.includes(action.mode)) {
              device.mode = action.mode;
            }
          }
        } else if (device.type === 'curtain') {
          if (action.position !== undefined) {
            device.position = Math.max(0, Math.min(100, action.position));
          }
        }
        
        updatedDevices.push({ ...device });
      }
    }
    
    writeJsonFile(ROOMS_DATA_PATH, data);
    
    console.log(`[定时任务] 场景执行成功: ${scene.name}`);
    return true;
  } catch (error) {
    console.error(`[定时任务] 场景执行失败:`, error.message);
    return false;
  }
}

/**
 * 检查并执行定时任务
 */
function checkAndExecuteTimers() {
  try {
    const now = new Date();
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const currentDay = now.getDay(); // 0=周日, 1-5=周一到周五, 6=周六
    const currentMinuteKey = `${currentTime}-${currentDay}`;

    const data = readJsonFile(TIMERS_DATA_PATH);
    
    for (const timer of data.timers) {
      if (!timer.enabled) continue;
      if (timer.time !== currentTime) continue;
      if (!timer.days.includes(currentDay)) continue;
      
      const executedKey = `${timer.id}-${currentMinuteKey}`;
      if (executedTimers.has(executedKey)) {
        continue;
      }
      
      executedTimers.set(executedKey, true);
      
      console.log(`[定时任务] 触发执行: ${timer.name} - ${timer.time}`);
      
      executeSceneInternal(timer.sceneId);
      
      setTimeout(() => {
        executedTimers.delete(executedKey);
      }, 90000);
    }
  } catch (error) {
    console.error(`[定时任务] 检查定时任务失败:`, error.message);
  }
}

// 启动定时任务轮询
setInterval(checkAndExecuteTimers, TIMER_CHECK_INTERVAL);
console.log(`[定时任务] 轮询已启动，间隔: ${TIMER_CHECK_INTERVAL}ms`);

// 初始化设备状态
initDeviceStatus();

// 启动心跳机制轮询
setInterval(performHeartbeatCheck, HEARTBEAT_INTERVAL);
console.log(`[心跳机制] 轮询已启动，间隔: ${HEARTBEAT_INTERVAL}ms`);

/**
 * 生成近30天用电趋势数据
 * 基于现有数据扩展
 */
function generate30DayTrendData() {
  const baseData = readJsonFile(ELECTRICITY_DATA_PATH).data;
  const today = new Date();
  const result = [];
  
  for (let i = 29; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(date.getDate() - i);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const dateStr = `${month}-${day}`;
    
    const baseIndex = baseData.findIndex(item => item.date === dateStr);
    let usage;
    if (baseIndex !== -1) {
      usage = baseData[baseIndex].usage;
    } else {
      usage = 3 + Math.random() * 2.5;
    }
    
    result.push({
      date: dateStr,
      usage: Math.round(usage * 100) / 100
    });
  }
  
  return result;
}

/**
 * 生成各房间用电占比数据
 * 基于房间设备数量和类型进行估算
 */
function generateRoomEnergyUsage() {
  const roomsData = readJsonFile(ROOMS_DATA_PATH).rooms;
  const totalUsage = 100;
  
  const deviceTypeWeights = {
    ac: 5,
    light: 2,
    curtain: 0.5
  };
  
  const roomUsage = [];
  let totalWeight = 0;
  
  for (const room of roomsData) {
    let roomWeight = 0;
    for (const device of room.devices) {
      roomWeight += deviceTypeWeights[device.type] || 1;
    }
    totalWeight += roomWeight;
    roomUsage.push({
      id: room.id,
      name: room.name,
      weight: roomWeight
    });
  }
  
  const result = roomUsage.map(room => ({
    name: room.name,
    value: Math.round((room.weight / totalWeight) * totalUsage * 100) / 100
  }));
  
  const sum = result.reduce((acc, item) => acc + item.value, 0);
  if (sum !== totalUsage) {
    result[result.length - 1].value = Math.round((totalUsage - (sum - result[result.length - 1].value)) * 100) / 100;
  }
  
  return result;
}

/**
 * 生成设备能耗排行榜
 */
function generateDeviceEnergyRanking() {
  const roomsData = readJsonFile(ROOMS_DATA_PATH).rooms;
  const devices = [];
  
  const deviceTypeEnergy = {
    ac: { name: '空调', icon: '❄️', baseEnergy: 1.5 },
    light: { name: '灯光', icon: '💡', baseEnergy: 0.3 },
    curtain: { name: '窗帘', icon: '📜', baseEnergy: 0.05 }
  };
  
  // 安防设备能耗配置（度/小时）
  const securityDeviceEnergy = {
    camera: { name: '摄像头', icon: '📹', baseEnergy: 0.02 },
    door_sensor: { name: '门磁', icon: '🚪', baseEnergy: 0.005 },
    window_sensor: { name: '门磁', icon: '🪟', baseEnergy: 0.005 },
    motion_sensor: { name: '人体感应', icon: '👁️', baseEnergy: 0.005 }
  };
  
  // 添加普通设备
  for (const room of roomsData) {
    for (const device of room.devices) {
      const typeInfo = deviceTypeEnergy[device.type] || { name: '未知', icon: '📱', baseEnergy: 0.5 };
      const onlineFactor = device.status ? 1 : 0.3;
      const energy = Math.round(typeInfo.baseEnergy * onlineFactor * (0.8 + Math.random() * 0.4) * 100) / 100;
      
      devices.push({
        id: device.id,
        name: device.name,
        roomName: room.name,
        type: device.type,
        typeName: typeInfo.name,
        icon: typeInfo.icon,
        energy: energy,
        status: device.status || false
      });
    }
  }
  
  // 添加安防设备
  if (securityState && securityState.sensors) {
    for (const sensor of securityState.sensors) {
      const typeInfo = securityDeviceEnergy[sensor.type] || { name: '安防设备', icon: '🛡️', baseEnergy: 0.005 };
      // 安防设备通常24小时在线，使用在线状态作为能耗系数
      const onlineFactor = sensor.online ? 1 : 0;
      const energy = Math.round(typeInfo.baseEnergy * 24 * onlineFactor * (0.8 + Math.random() * 0.4) * 100) / 100;
      
      devices.push({
        id: sensor.id,
        name: sensor.name,
        roomName: sensor.location || '安防区域',
        type: sensor.type,
        typeName: typeInfo.name,
        icon: typeInfo.icon,
        energy: energy,
        status: sensor.online || false
      });
    }
  }
  
  devices.sort((a, b) => b.energy - a.energy);
  return devices;
}

/**
 * 节能建议算法
 * 根据能耗数据生成节能建议
 */
function generateEnergySavingTips() {
  const tips = [];
  const roomsData = readJsonFile(ROOMS_DATA_PATH).rooms;
  
  let acCount = 0;
  let activeACCount = 0;
  let lightCount = 0;
  let activeLightCount = 0;
  let totalDevices = 0;
  let activeDevices = 0;
  
  for (const room of roomsData) {
    for (const device of room.devices) {
      totalDevices++;
      
      if (device.status) {
        activeDevices++;
      }
      
      if (device.type === 'ac') {
        acCount++;
        if (device.status) {
          activeACCount++;
          
          if (device.temperature && device.temperature < 24) {
            tips.push({
              type: 'warning',
              icon: '🌡️',
              title: '空调温度过低',
              description: `检测到空调温度设置为${device.temperature}℃，建议设置在24-26℃之间以节约能源。`,
              priority: 'high'
            });
          }
          
          if (device.temperature && device.temperature > 27) {
            tips.push({
              type: 'info',
              icon: '🌡️',
              title: '空调温度较高',
              description: `检测到空调温度设置为${device.temperature}℃，冬季建议设置在20-24℃之间。`,
              priority: 'medium'
            });
          }
        }
      }
      
      if (device.type === 'light') {
        lightCount++;
        if (device.status) {
          activeLightCount++;
          
          if (device.brightness && device.brightness > 80) {
            tips.push({
              type: 'info',
              icon: '💡',
              title: '灯光亮度过高',
              description: `检测到灯光明度为${device.brightness}%，适当降低亮度可以节约能源。`,
              priority: 'low'
            });
          }
        }
      }
    }
  }
  
  if (acCount > 0) {
    const acRatio = acCount > 0 ? (activeACCount / acCount) * 100 : 0;
    
    if (acRatio > 50) {
      tips.push({
        type: 'warning',
        icon: '⚡',
        title: '空调使用率过高',
        description: `当前有${activeACCount}/${acCount}台空调正在运行，空调能耗占比较大。建议适当关闭不使用的空调。`,
        priority: 'high'
      });
    }
  }
  
  if (activeDevices === totalDevices && totalDevices > 3) {
    tips.push({
      type: 'info',
      icon: '✅',
      title: '所有设备均在运行',
      description: `当前所有${totalDevices}台设备均在运行中。建议关闭不需要使用的设备以节约能源。`,
      priority: 'medium'
    });
  }
  
  if (tips.length === 0) {
    tips.push({
      type: 'success',
      icon: '🎉',
      title: '能耗状态良好',
      description: '当前设备使用状态合理，继续保持良好的节能习惯！',
      priority: 'low'
    });
  }
  
  const priorityOrder = { high: 0, medium: 1, low: 2 };
  tips.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);
  
  return tips;
}

/**
 * GET /api/energy/analysis
 * 获取能耗分析数据
 */
app.get('/api/energy/analysis', (req, res) => {
  try {
    const roomUsage = generateRoomEnergyUsage();
    const trendData = generate30DayTrendData();
    const deviceRanking = generateDeviceEnergyRanking();
    const energyTips = generateEnergySavingTips();
    
    const totalUsage = deviceRanking.reduce((sum, device) => sum + device.energy, 0);
    const todayUsage = trendData[trendData.length - 1]?.usage || 0;
    const yesterdayUsage = trendData[trendData.length - 2]?.usage || 0;
    const usageChange = yesterdayUsage > 0 
      ? Math.round(((todayUsage - yesterdayUsage) / yesterdayUsage) * 100 * 10) / 10 
      : 0;
    
    const analysisData = {
      summary: {
        totalUsage: Math.round(totalUsage * 100) / 100,
        todayUsage: todayUsage,
        usageChange: usageChange,
        activeDevices: deviceRanking.filter(d => d.status).length,
        totalDevices: deviceRanking.length
      },
      roomUsage: roomUsage,
      trendData: trendData,
      deviceRanking: deviceRanking,
      energyTips: energyTips
    };
    
    res.json({
      success: true,
      data: analysisData
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取能耗分析数据失败',
      error: error.message
    });
  }
});

// ============================================
// 安防监控模块 API 接口
// ============================================

/**
 * GET /api/security/status
 * 返回布防状态和传感器列表
 */
app.get('/api/security/status', (req, res) => {
  try {
    const status = getSecurityStatus();
    
    res.json({
      success: true,
      data: status
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '获取安防状态失败',
      error: error.message
    });
  }
});

/**
 * POST /api/security/arm
 * 布防
 */
app.post('/api/security/arm', (req, res) => {
  try {
    const result = armSecurity();
    
    res.json({
      success: result.success,
      message: result.message,
      data: {
        countdown: result.countdown
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '布防失败',
      error: error.message
    });
  }
});

/**
 * POST /api/security/disarm
 * 撤防
 */
app.post('/api/security/disarm', (req, res) => {
  try {
    const result = disarmSecurity();
    
    res.json({
      success: result.success,
      message: result.message
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '撤防失败',
      error: error.message
    });
  }
});

/**
 * POST /api/security/simulate/:deviceId
 * 手动模拟传感器触发
 */
app.post('/api/security/simulate/:deviceId', (req, res) => {
  try {
    const deviceId = req.params.deviceId;
    const result = simulateSensorTrigger(deviceId);
    
    if (!result.success) {
      return res.status(404).json({
        success: false,
        message: result.message
      });
    }
    
    res.json({
      success: true,
      message: result.message,
      data: {
        sensor: result.sensor,
        alarmTriggered: result.alarmTriggered
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '模拟传感器触发失败',
      error: error.message
    });
  }
});

/**
 * POST /api/security/dismiss-alarm
 * 解除报警
 */
app.post('/api/security/dismiss-alarm', (req, res) => {
  try {
    const result = dismissAlarm();
    
    if (!result.success) {
      return res.status(400).json({
        success: false,
        message: result.message
      });
    }
    
    res.json({
      success: true,
      message: result.message
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: '解除报警失败',
      error: error.message
    });
  }
});

// 启动服务器
app.listen(PORT, () => {
  // 初始化安防状态
  initSecurityState();
  
  console.log(`智能家居后端服务器已启动`);
  console.log(`服务器地址: http://localhost:${PORT}`);
  console.log(`API接口:`);
  console.log(`  GET  /api/rooms              - 获取房间及设备状态`);
  console.log(`  POST /api/device/:id/control - 控制设备`);
  console.log(`  PUT  /api/device/:id/position - 更新设备坐标`);
  console.log(`  POST /api/scene/:id          - 执行场景`);
  console.log(`  GET  /api/electricity        - 获取用电量数据`);
  console.log(`  GET  /api/devices/status     - 获取所有设备在线状态`);
  console.log(`  POST /api/device/:id/simulate - 模拟设备离线/恢复`);
  console.log(`  GET  /api/logs               - 获取操作日志`);
  console.log(`  GET  /api/energy/analysis    - 获取能耗分析数据`);
  console.log(`  --- 安防模块接口 ---`);
  console.log(`  GET  /api/security/status    - 获取安防状态`);
  console.log(`  POST /api/security/arm       - 布防`);
  console.log(`  POST /api/security/disarm    - 撤防`);
  console.log(`  POST /api/security/simulate/:deviceId - 模拟传感器触发`);
  console.log(`  POST /api/security/dismiss-alarm - 解除报警`);
});
