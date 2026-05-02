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
 *   "roomId": "living-room"  // 要执行场景的房间ID
 * }
 */
app.post('/api/scene/:id', (req, res) => {
  try {
    const sceneId = req.params.id;
    const { roomId } = req.body;
    
    if (!roomId) {
      return res.status(400).json({
        success: false,
        message: '缺少房间ID参数'
      });
    }
    
    const data = readJsonFile(ROOMS_DATA_PATH);
    
    // 查找场景
    const scene = data.scenes.find(s => s.id === sceneId);
    if (!scene) {
      return res.status(404).json({
        success: false,
        message: '未找到指定场景'
      });
    }
    
    // 查找房间
    const room = data.rooms.find(r => r.id === roomId);
    if (!room) {
      return res.status(404).json({
        success: false,
        message: '未找到指定房间'
      });
    }
    
    const updatedDevices = [];
    
    // 执行场景动作
    for (const action of scene.actions) {
      // 找到房间中对应类型的设备
      const devices = room.devices.filter(d => d.type === action.deviceType);
      
      for (const device of devices) {
        if (action.deviceType === 'light') {
          if (action.status !== undefined) {
            device.status = action.status;
          }
          if (action.brightness !== undefined) {
            device.brightness = action.brightness;
          }
        } else if (action.deviceType === 'ac') {
          if (action.status !== undefined) {
            device.status = action.status;
          }
          if (action.temperature !== undefined) {
            device.temperature = action.temperature;
          }
          if (action.mode !== undefined) {
            device.mode = action.mode;
          }
        } else if (action.deviceType === 'curtain') {
          if (action.position !== undefined) {
            device.position = action.position;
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

// 启动服务器
app.listen(PORT, () => {
  console.log(`智能家居后端服务器已启动`);
  console.log(`服务器地址: http://localhost:${PORT}`);
  console.log(`API接口:`);
  console.log(`  GET  /api/rooms           - 获取房间及设备状态`);
  console.log(`  POST /api/device/:id/control - 控制设备`);
  console.log(`  POST /api/scene/:id       - 执行场景`);
  console.log(`  GET  /api/electricity     - 获取用电量数据`);
});
