import axios from 'axios';

const API_BASE_URL = 'http://localhost:3000/api';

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

export default api;
