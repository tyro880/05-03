import axios from 'axios';

const API_BASE_URL = 'http://localhost:4000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json'
  }
});

export const roomApi = {
  /**
   * 获取所有房间及设备状态
   */
  getAllRooms() {
    return api.get('/rooms');
  }
};

export const deviceApi = {
  /**
   * 控制单个设备
   * @param {string} deviceId 设备ID
   * @param {object} controlData 控制参数
   */
  controlDevice(deviceId, controlData) {
    return api.post(`/device/${deviceId}/control`, controlData);
  },
  
  /**
   * 更新设备坐标位置
   * @param {string} deviceId 设备ID
   * @param {number} x X坐标
   * @param {number} y Y坐标
   */
  updateDevicePosition(deviceId, x, y) {
    return api.put(`/device/${deviceId}/position`, { x, y });
  }
};

export const sceneApi = {
  /**
   * 执行场景
   * @param {string} sceneId 场景ID
   * @param {string} roomId 房间ID
   */
  executeScene(sceneId, roomId) {
    return api.post(`/scene/${sceneId}`, { roomId });
  },

  /**
   * 创建自定义场景
   * @param {object} sceneData 场景数据
   */
  createScene(sceneData) {
    return api.post('/scenes', sceneData);
  },

  /**
   * 更新自定义场景
   * @param {string} sceneId 场景ID
   * @param {object} sceneData 场景数据
   */
  updateScene(sceneId, sceneData) {
    return api.put(`/scenes/${sceneId}`, sceneData);
  },

  /**
   * 删除自定义场景
   * @param {string} sceneId 场景ID
   */
  deleteScene(sceneId) {
    return api.delete(`/scenes/${sceneId}`);
  }
};

export const timerApi = {
  /**
   * 获取所有定时任务
   */
  getAllTimers() {
    return api.get('/timers');
  },

  /**
   * 创建定时任务
   * @param {object} timerData 定时任务数据
   */
  createTimer(timerData) {
    return api.post('/timers', timerData);
  },

  /**
   * 删除定时任务
   * @param {string} timerId 定时任务ID
   */
  deleteTimer(timerId) {
    return api.delete(`/timers/${timerId}`);
  }
};

export const electricityApi = {
  /**
   * 获取近7天用电量数据
   */
  getElectricityData() {
    return api.get('/electricity');
  }
};

export const deviceStatusApi = {
  /**
   * 获取所有设备在线状态
   */
  getAllDevicesStatus() {
    return api.get('/devices/status');
  },

  /**
   * 模拟设备离线/恢复
   * @param {string} deviceId 设备ID
   * @param {boolean} simulateOffline true=模拟离线, false=恢复在线
   */
  simulateDeviceStatus(deviceId, simulateOffline) {
    return api.post(`/device/${deviceId}/simulate`, { simulateOffline });
  }
};

export const logsApi = {
  /**
   * 获取操作日志
   */
  getLogs() {
    return api.get('/logs');
  }
};

export const energyApi = {
  /**
   * 获取能耗分析数据
   */
  getEnergyAnalysis() {
    return api.get('/energy/analysis');
  }
};

export const securityApi = {
  /**
   * 获取安防状态
   */
  getStatus() {
    return api.get('/security/status');
  },

  /**
   * 布防
   */
  arm() {
    return api.post('/security/arm');
  },

  /**
   * 撤防
   */
  disarm() {
    return api.post('/security/disarm');
  },

  /**
   * 模拟传感器触发
   * @param {string} deviceId 设备ID
   */
  simulateTrigger(deviceId) {
    return api.post(`/security/simulate/${deviceId}`);
  },

  /**
   * 解除报警
   */
  dismissAlarm() {
    return api.post('/security/dismiss-alarm');
  }
};

export default api;
