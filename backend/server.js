const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;

// 中间件配置
app.use(cors());
app.use(bodyParser.json());

// 数据文件路径
const ROOMS_DATA_PATH = path.join(__dirname, 'data', 'rooms.json');
const ELECTRICITY_DATA_PATH = path.join(__dirname, 'data', 'electricity.json');
const TIMERS_DATA_PATH = path.join(__dirname, 'data', 'timers.json');

// 定时任务轮询间隔（毫秒）
const TIMER_CHECK_INTERVAL = 1000;

// 已执行的定时任务（用于去重，防止同一分钟内多次执行）
const executedTimers = new Map();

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

// 启动服务器
app.listen(PORT, () => {
  console.log(`智能家居后端服务器已启动`);
  console.log(`服务器地址: http://localhost:${PORT}`);
  console.log(`API接口:`);
  console.log(`  GET  /api/rooms              - 获取房间及设备状态`);
  console.log(`  POST /api/device/:id/control - 控制设备`);
  console.log(`  PUT  /api/device/:id/position - 更新设备坐标`);
  console.log(`  POST /api/scene/:id          - 执行场景`);
  console.log(`  GET  /api/electricity        - 获取用电量数据`);
});
