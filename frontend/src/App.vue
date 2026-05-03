<template>
  <div class="app-container" :style="containerStyle">
    <!-- 左侧导航 -->
    <div class="sidebar">
      <div class="sidebar-header">
        <h2>🏠 智能家居</h2>
      </div>
      
      <!-- 导航菜单 -->
      <div class="nav-menu">
        <button
          class="nav-item"
          :class="{ 'is-active': currentView === 'home' }"
          @click="currentView = 'home'"
        >
          <span class="nav-icon">🏠</span>
          <span class="nav-label">首页</span>
        </button>
        <button
          class="nav-item"
          :class="{ 'is-active': currentView === 'security' }"
          @click="currentView = 'security'"
        >
          <span class="nav-icon">🛡️</span>
          <span class="nav-label">安防中心</span>
        </button>
        <button
          class="nav-item"
          :class="{ 'is-active': currentView === 'energy' }"
          @click="currentView = 'energy'"
        >
          <span class="nav-icon">📊</span>
          <span class="nav-label">能耗分析</span>
        </button>
      </div>
      
      <!-- 户型图区域（仅首页显示） -->
      <div v-if="currentView === 'home'" class="floor-plan-wrapper">
        <FloorPlan
          :rooms="rooms"
          :current-room-id="currentRoomId"
          @select-room="selectRoom"
          @control-device="handleDeviceControl"
        />
      </div>
    </div>

    <!-- 主内容区域 -->
    <div class="main-content" v-if="currentView === 'home'">
      <!-- 顶部场景按钮 -->
      <div class="header">
        <div class="room-title">
          <h1>{{ currentRoomName }}</h1>
        </div>
        <div class="header-right">
          <div class="scene-buttons">
            <div
              v-for="scene in scenes"
              :key="scene.id"
              class="scene-btn-wrapper"
            >
              <button
                class="scene-btn"
                :class="{ 'is-custom': scene.isCustom }"
                @click="executeScene(scene.id)"
              >
                {{ scene.name }}
              </button>
              <div v-if="scene.isCustom" class="scene-actions">
                <button class="action-btn" @click.stop="editScene(scene)" title="编辑">✏️</button>
                <button class="action-btn action-delete" @click.stop="deleteScene(scene)" title="删除">🗑️</button>
              </div>
            </div>
            <button class="scene-btn add-scene-btn" @click="openCreateModal">
              <span class="plus-icon">+</span>
            </button>
          </div>
          
          <!-- 报警铃铛 -->
          <div class="alarm-bell-wrapper">
            <button 
              class="alarm-bell-btn" 
              @click="toggleAlarmModal"
              :class="{ 'has-alarm': state.offlineCount > 0 }"
            >
              <span class="bell-icon">🔔</span>
              <span v-if="state.offlineCount > 0" class="alarm-badge">
                {{ state.offlineCount > 99 ? '99+' : state.offlineCount }}
              </span>
            </button>
          </div>
        </div>
      </div>

      <!-- 设备卡片区域 -->
      <div class="device-area">
        <div class="device-grid">
          <DeviceCard
            v-for="device in currentRoomDevices"
            :key="device.id"
            :device="device"
            @control="handleDeviceControl"
            @simulate-toggle="handleSimulateToggle"
          />
        </div>

        <!-- 右侧面板 -->
        <div class="right-panel">
          <!-- 定时任务区域 -->
          <div class="timer-container">
            <div class="timer-header">
              <div class="timer-title">⏰ 定时任务</div>
              <button class="add-timer-btn" @click="openTimerModal">
                <span class="plus-icon">+</span>
              </button>
            </div>
            <div class="timer-list">
              <div
                v-for="timer in timers"
                :key="timer.id"
                class="timer-item"
                :class="{ disabled: !timer.enabled }"
              >
                <div class="timer-info">
                  <div class="timer-name">{{ timer.name }}</div>
                  <div class="timer-details">
                    <span class="timer-time">{{ timer.time }}</span>
                    <span class="timer-scene">{{ getSceneName(timer.sceneId) }}</span>
                  </div>
                  <div class="timer-days">
                    {{ formatDays(timer.days) }}
                  </div>
                </div>
                <button 
                  class="delete-timer-btn" 
                  @click.stop="deleteTimer(timer)"
                  title="删除"
                >
                  🗑️
                </button>
              </div>
              <div v-if="timers.length === 0" class="timer-empty">
                暂无定时任务，点击 + 添加
              </div>
            </div>
          </div>

          <!-- 右下角 ECharts 图表 -->
          <div class="chart-container">
            <div class="chart-title">📊 近7天用电量 (度)</div>
            <div ref="chartRef" class="chart"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- 场景表单弹窗 -->
    <SceneFormModal
      :visible="modalVisible"
      :rooms="rooms"
      :editingScene="editingScene"
      @close="closeModal"
      @submit="handleModalSubmit"
    />

    <!-- 定时任务表单弹窗 -->
    <TimerFormModal
      :visible="timerModalVisible"
      :scenes="scenes"
      @close="closeTimerModal"
      @submit="handleTimerSubmit"
    />

    <!-- 报警列表弹窗 -->
    <div v-if="alarmModalVisible" class="alarm-modal-overlay" @click.self="closeAlarmModal">
      <div class="alarm-modal">
        <div class="alarm-modal-header">
          <span class="alarm-modal-title">🔔 设备报警</span>
          <button class="alarm-close-btn" @click="closeAlarmModal">×</button>
        </div>
        
        <div class="alarm-modal-body">
          <!-- 离线设备列表 -->
          <div v-if="state.offlineDevices.length > 0" class="offline-devices-section">
            <div class="section-header">
              <span class="section-title">离线设备 ({{ state.offlineDevices.length }})</span>
              <button 
                class="reconnect-all-btn" 
                @click="reconnectAllDevices"
              >
                🔄 一键重连测试
              </button>
            </div>
            
            <div class="offline-device-list">
              <div 
                v-for="device in state.offlineDevices" 
                :key="device.id"
                class="offline-device-item"
              >
                <div class="offline-device-info">
                  <div class="offline-device-icon-blinking">
                    <span class="device-type-icon">{{ getDeviceTypeIcon(device.type) }}</span>
                  </div>
                  <div class="offline-device-details">
                    <div class="offline-device-name">{{ device.name }}</div>
                    <div class="offline-device-room">
                      <span class="room-label">位置:</span>
                      <span class="room-name">{{ device.roomName }}</span>
                    </div>
                    <div class="offline-device-duration">
                      <span class="duration-label">离线时长:</span>
                      <span class="duration-value">{{ device.duration.formatted }}</span>
                    </div>
                  </div>
                </div>
                <div class="offline-device-actions">
                  <button 
                    class="reconnect-btn" 
                    @click="reconnectDevice(device.id)"
                  >
                    重连测试
                  </button>
                </div>
              </div>
            </div>
          </div>
          
          <!-- 无离线设备时的提示 -->
          <div v-else class="no-alarm-section">
            <div class="no-alarm-icon">✅</div>
            <div class="no-alarm-text">所有设备运行正常</div>
          </div>
          
          <!-- 操作日志 -->
          <div class="logs-section">
            <div class="section-header">
              <span class="section-title">📋 操作日志</span>
              <button 
                class="refresh-logs-btn" 
                @click="loadLogs"
              >
                刷新
              </button>
            </div>
            
            <div class="logs-list">
              <div 
                v-for="log in state.operationLogs" 
                :key="log.id"
                class="log-item"
                :class="{ 'log-online': log.type === 'online', 'log-offline': log.type === 'offline' }"
              >
                <span class="log-icon">{{ log.type === 'online' ? '🟢' : '🔴' }}</span>
                <div class="log-content">
                  <div class="log-message">{{ log.message }}</div>
                  <div class="log-time">{{ formatTimestamp(log.timestamp) }}</div>
                </div>
              </div>
              
              <div v-if="state.operationLogs.length === 0" class="no-logs">
                暂无操作日志
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 安防中心页面 -->
    <SecurityCenter
      v-if="currentView === 'security'"
      @go-back="currentView = 'home'"
    />

    <!-- 能耗分析页面 -->
    <EnergyAnalysis
      v-if="currentView === 'energy'"
      @go-back="currentView = 'home'"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch, nextTick, reactive, onUnmounted } from 'vue';
import * as echarts from 'echarts';
import { roomApi, deviceApi, sceneApi, electricityApi, timerApi, deviceStatusApi, logsApi } from './api';
import EnergyAnalysis from './components/EnergyAnalysis.vue';
import SecurityCenter from './components/SecurityCenter.vue';
import DeviceCard from './components/DeviceCard.vue';
import SceneFormModal from './components/SceneFormModal.vue';
import TimerFormModal from './components/TimerFormModal.vue';
import FloorPlan from './components/FloorPlan.vue';

// 状态刷新间隔（毫秒）
const STATUS_REFRESH_INTERVAL = 5000;

// 当前视图：'home' | 'security' | 'energy'
const currentView = ref('home');

const state = reactive({
  rooms: [],
  scenes: [],
  currentRoomId: 'living-room',
  electricityData: [],
  timers: [],
  // 设备状态管理
  devicesStatus: [], // 所有设备的在线状态
  offlineDevices: [], // 离线设备列表
  offlineCount: 0, // 离线设备数量
  // 操作日志
  operationLogs: []
});

// 报警铃铛弹窗显示状态
const alarmModalVisible = ref(false);
// 状态刷新定时器
let statusRefreshTimer = null;

const chartRef = ref(null);
let chartInstance = null;

const modalVisible = ref(false);
const editingScene = ref(null);

const timerModalVisible = ref(false);

const currentRoomName = computed(() => {
  const room = state.rooms.find(r => r.id === state.currentRoomId);
  return room ? room.name : '客厅';
});

const currentRoomDevices = computed(() => {
  const room = state.rooms.find(r => r.id === state.currentRoomId);
  return room ? room.devices : [];
});

const containerStyle = computed(() => {
  // 能耗分析页面使用固定背景色
  if (currentView.value === 'energy') {
    return { backgroundColor: '#1a1a2e' };
  }
  
  const room = state.rooms.find(r => r.id === state.currentRoomId);
  if (!room) {
    return { backgroundColor: '#1a1a2e' };
  }

  const lights = room.devices.filter(d => d.type === 'light');
  
  if (lights.length === 0) {
    return { backgroundColor: '#1a1a2e' };
  }

  const activeLights = lights.filter(l => l.status);
  if (activeLights.length === 0) {
    return { backgroundColor: '#1a1a2e' };
  }

  const avgBrightness = activeLights.reduce((sum, light) => sum + light.brightness, 0) / activeLights.length;
  
  const baseR = 26;
  const baseG = 26;
  const baseB = 46;
  const maxR = 45;
  const maxG = 45;
  const maxB = 68;

  const r = Math.round(baseR + (maxR - baseR) * (avgBrightness / 100));
  const g = Math.round(baseG + (maxG - baseG) * (avgBrightness / 100));
  const b = Math.round(baseB + (maxB - baseB) * (avgBrightness / 100));

  return {
    backgroundColor: `rgb(${r}, ${g}, ${b})`
  };
});

const rooms = computed(() => state.rooms);
const scenes = computed(() => state.scenes);
const currentRoomId = computed(() => state.currentRoomId);
const timers = computed(() => state.timers);

const getRoomIcon = (roomId) => {
  const icons = {
    'living-room': '🛋️',
    'bedroom': '🛏️'
  };
  return icons[roomId] || '🏠';
};

const selectRoom = (roomId) => {
  console.log('切换房间:', roomId);
  state.currentRoomId = roomId;
};

// 获取场景名称
const getSceneName = (sceneId) => {
  const scene = state.scenes.find(s => s.id === sceneId);
  return scene ? scene.name : '未知场景';
};

// 格式化重复日期
const formatDays = (days) => {
  if (!days || days.length === 0) return '无';
  
  const allDays = [0, 1, 2, 3, 4, 5, 6];
  const weekDays = [1, 2, 3, 4, 5];
  const weekend = [0, 6];
  
  if (days.length === 7 && days.every(d => allDays.includes(d))) {
    return '每天';
  }
  if (days.length === 5 && days.every(d => weekDays.includes(d))) {
    return '工作日';
  }
  if (days.length === 2 && days.every(d => weekend.includes(d))) {
    return '周末';
  }
  
  const dayLabels = ['日', '一', '二', '三', '四', '五', '六'];
  const sortedDays = [...days].sort((a, b) => a - b);
  return '每周' + sortedDays.map(d => dayLabels[d]).join('、');
};

// 打开定时任务弹窗
const openTimerModal = () => {
  timerModalVisible.value = true;
};

// 关闭定时任务弹窗
const closeTimerModal = () => {
  timerModalVisible.value = false;
};

// 处理定时任务提交
const handleTimerSubmit = async (timerData) => {
  console.log('提交定时任务:', timerData);
  
  try {
    const response = await timerApi.createTimer(timerData);
    console.log('创建定时任务响应:', response.data);
    
    if (response.data.success) {
      state.timers.push(response.data.data);
      console.log('定时任务创建成功');
      closeTimerModal();
    } else {
      console.error('定时任务创建失败:', response.data.message);
    }
  } catch (error) {
    console.error('定时任务创建请求失败:', error);
    if (error.response) {
      console.error('响应数据:', error.response.data);
    }
  }
};

// 删除定时任务
const deleteTimer = async (timer) => {
  if (!confirm(`确定要删除定时任务"${timer.name}"吗？`)) {
    return;
  }

  console.log('删除定时任务:', timer.id);
  
  try {
    const response = await timerApi.deleteTimer(timer.id);
    console.log('删除定时任务响应:', response.data);
    
    if (response.data.success) {
      const index = state.timers.findIndex(t => t.id === timer.id);
      if (index !== -1) {
        state.timers.splice(index, 1);
      }
      console.log('定时任务删除成功');
    } else {
      console.error('定时任务删除失败:', response.data.message);
    }
  } catch (error) {
    console.error('定时任务删除请求失败:', error);
    if (error.response) {
      console.error('响应数据:', error.response.data);
    }
  }
};

// 加载定时任务
const loadTimers = async () => {
  try {
    console.log('请求 /api/timers...');
    const response = await timerApi.getAllTimers();
    console.log('timers 响应:', response.data);
    
    if (response.data.success) {
      state.timers = response.data.data;
      console.log('定时任务数据:', state.timers);
    }
  } catch (error) {
    console.error('加载定时任务失败:', error);
  }
};

// ============================================
// 设备状态管理相关方法
// ============================================

/**
 * 加载所有设备状态
 */
const loadDevicesStatus = async () => {
  try {
    const response = await deviceStatusApi.getAllDevicesStatus();
    
    if (response.data.success) {
      const { devices, offlineCount } = response.data.data;
      
      state.devicesStatus = devices;
      state.offlineCount = offlineCount;
      state.offlineDevices = devices.filter(d => !d.online);
      
      // 将在线状态合并到设备数据中，供组件使用
      mergeDeviceStatusToRooms();
    }
  } catch (error) {
    console.error('加载设备状态失败:', error);
  }
};

/**
 * 将设备在线状态合并到房间设备数据中
 */
const mergeDeviceStatusToRooms = () => {
  for (const room of state.rooms) {
    for (const device of room.devices) {
      const statusInfo = state.devicesStatus.find(s => s.id === device.id);
      if (statusInfo) {
        device.online = statusInfo.online;
        device.duration = statusInfo.duration;
      } else {
        // 默认在线
        device.online = true;
      }
    }
  }
};

/**
 * 加载操作日志
 */
const loadLogs = async () => {
  try {
    const response = await logsApi.getLogs();
    
    if (response.data.success) {
      state.operationLogs = response.data.data.logs || [];
    }
  } catch (error) {
    console.error('加载操作日志失败:', error);
  }
};

/**
 * 切换报警弹窗显示
 */
const toggleAlarmModal = () => {
  alarmModalVisible.value = !alarmModalVisible.value;
  if (alarmModalVisible.value) {
    // 打开弹窗时刷新数据
    loadDevicesStatus();
    loadLogs();
  }
};

/**
 * 关闭报警弹窗
 */
const closeAlarmModal = () => {
  alarmModalVisible.value = false;
};

/**
 * 处理模拟离线/恢复切换
 * @param {string} deviceId 设备ID
 * @param {boolean} simulateOffline 是否模拟离线
 */
const handleSimulateToggle = async (deviceId, simulateOffline) => {
  try {
    const response = await deviceStatusApi.simulateDeviceStatus(deviceId, simulateOffline);
    
    if (response.data.success) {
      console.log('模拟设备状态切换成功:', response.data.message);
      // 刷新状态
      await loadDevicesStatus();
      await loadLogs();
    }
  } catch (error) {
    console.error('模拟设备状态切换失败:', error);
  }
};

/**
 * 单个设备重连测试（实际上是模拟恢复在线）
 * @param {string} deviceId 设备ID
 */
const reconnectDevice = async (deviceId) => {
  try {
    const response = await deviceStatusApi.simulateDeviceStatus(deviceId, false);
    
    if (response.data.success) {
      console.log('设备重连测试成功:', response.data.message);
      // 刷新状态
      await loadDevicesStatus();
      await loadLogs();
    }
  } catch (error) {
    console.error('设备重连测试失败:', error);
  }
};

/**
 * 一键重连所有离线设备
 */
const reconnectAllDevices = async () => {
  try {
    const offlineDevices = [...state.offlineDevices];
    
    for (const device of offlineDevices) {
      await deviceStatusApi.simulateDeviceStatus(device.id, false);
    }
    
    // 刷新状态
    await loadDevicesStatus();
    await loadLogs();
    
    console.log('一键重连完成');
  } catch (error) {
    console.error('一键重连失败:', error);
  }
};

/**
 * 启动状态刷新定时器
 */
const startStatusRefresh = () => {
  if (statusRefreshTimer) {
    clearInterval(statusRefreshTimer);
  }
  
  // 立即执行一次
  loadDevicesStatus();
  loadLogs();
  
  // 定时刷新
  statusRefreshTimer = setInterval(() => {
    loadDevicesStatus();
  }, STATUS_REFRESH_INTERVAL);
  
  console.log(`[状态刷新] 定时器已启动，间隔: ${STATUS_REFRESH_INTERVAL}ms`);
};

/**
 * 停止状态刷新定时器
 */
const stopStatusRefresh = () => {
  if (statusRefreshTimer) {
    clearInterval(statusRefreshTimer);
    statusRefreshTimer = null;
    console.log('[状态刷新] 定时器已停止');
  }
};

/**
 * 获取设备类型图标
 * @param {string} type 设备类型
 * @returns {string} 图标
 */
const getDeviceTypeIcon = (type) => {
  const icons = {
    light: '💡',
    ac: '❄️',
    curtain: '📜'
  };
  return icons[type] || '📱';
};

/**
 * 格式化时间戳
 * @param {number} timestamp 时间戳
 * @returns {string} 格式化后的时间字符串
 */
const formatTimestamp = (timestamp) => {
  const date = new Date(timestamp);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
};

const handleDeviceControl = async (deviceId, controlData) => {
  console.log('handleDeviceControl - 设备ID:', deviceId, '控制数据:', controlData);
  
  try {
    const response = await deviceApi.controlDevice(deviceId, controlData);
    console.log('API响应:', response.data);
    
    if (response.data.success) {
      updateDeviceState(deviceId, response.data.data);
      console.log('设备控制成功:', response.data.message);
    } else {
      console.error('设备控制失败:', response.data.message);
    }
  } catch (error) {
    console.error('设备控制请求失败:', error);
    if (error.response) {
      console.error('响应数据:', error.response.data);
    }
  }
};

const updateDeviceState = (deviceId, newState) => {
  console.log('updateDeviceState - 设备ID:', deviceId, '新状态:', newState);
  
  for (const room of state.rooms) {
    const deviceIndex = room.devices.findIndex(d => d.id === deviceId);
    if (deviceIndex !== -1) {
      console.log('找到设备，更新状态');
      Object.assign(room.devices[deviceIndex], newState);
      console.log('更新后的设备:', room.devices[deviceIndex]);
      break;
    }
  }
};

const executeScene = async (sceneId) => {
  console.log('执行场景:', sceneId, '当前房间:', state.currentRoomId);
  
  try {
    const response = await sceneApi.executeScene(sceneId, state.currentRoomId);
    console.log('场景API响应:', response.data);
    
    if (response.data.success) {
      const updatedDevices = response.data.data.updatedDevices;
      console.log('需要更新的设备:', updatedDevices);
      
      for (const device of updatedDevices) {
        updateDeviceState(device.id, device);
      }
      console.log('场景执行成功:', response.data.message);
    } else {
      console.error('场景执行失败:', response.data.message);
    }
  } catch (error) {
    console.error('场景执行请求失败:', error);
    if (error.response) {
      console.error('响应数据:', error.response.data);
    }
  }
};

const openCreateModal = () => {
  editingScene.value = null;
  modalVisible.value = true;
};

const editScene = (scene) => {
  console.log('编辑场景:', scene);
  editingScene.value = { ...scene };
  modalVisible.value = true;
};

const deleteScene = async (scene) => {
  if (!confirm(`确定要删除场景"${scene.name}"吗？`)) {
    return;
  }

  console.log('删除场景:', scene.id);
  
  try {
    const response = await sceneApi.deleteScene(scene.id);
    console.log('删除场景响应:', response.data);
    
    if (response.data.success) {
      const index = state.scenes.findIndex(s => s.id === scene.id);
      if (index !== -1) {
        state.scenes.splice(index, 1);
      }
      console.log('场景删除成功');
    } else {
      console.error('场景删除失败:', response.data.message);
    }
  } catch (error) {
    console.error('场景删除请求失败:', error);
    if (error.response) {
      console.error('响应数据:', error.response.data);
    }
  }
};

const closeModal = () => {
  modalVisible.value = false;
  editingScene.value = null;
};

const handleModalSubmit = async (sceneData) => {
  console.log('提交场景数据:', sceneData);
  
  try {
    let response;
    if (editingScene.value) {
      response = await sceneApi.updateScene(editingScene.value.id, sceneData);
      console.log('更新场景响应:', response.data);
      
      if (response.data.success) {
        const index = state.scenes.findIndex(s => s.id === editingScene.value.id);
        if (index !== -1) {
          state.scenes[index] = { ...response.data.data };
        }
      }
    } else {
      response = await sceneApi.createScene(sceneData);
      console.log('创建场景响应:', response.data);
      
      if (response.data.success) {
        state.scenes.push(response.data.data);
      }
    }
    
    if (response.data.success) {
      console.log('场景保存成功');
      closeModal();
    } else {
      console.error('场景保存失败:', response.data.message);
    }
  } catch (error) {
    console.error('场景保存请求失败:', error);
    if (error.response) {
      console.error('响应数据:', error.response.data);
    }
  }
};

const initChart = () => {
  if (!chartRef.value) return;

  if (chartInstance) {
    chartInstance.dispose();
  }

  chartInstance = echarts.init(chartRef.value);

  const option = {
    tooltip: {
      trigger: 'axis',
      axisPointer: {
        type: 'shadow'
      }
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      top: '10%',
      containLabel: true
    },
    xAxis: {
      type: 'category',
      data: state.electricityData.map(item => item.date),
      axisLabel: {
        color: '#a0a0c0'
      },
      axisLine: {
        lineStyle: {
          color: '#4a4a6a'
        }
      }
    },
    yAxis: {
      type: 'value',
      name: '用电量 (度)',
      nameTextStyle: {
        color: '#a0a0c0'
      },
      axisLabel: {
        color: '#a0a0c0'
      },
      axisLine: {
        lineStyle: {
          color: '#4a4a6a'
        }
      },
      splitLine: {
        lineStyle: {
          color: '#3a3a5a'
        }
      }
    },
    series: [
      {
        name: '用电量',
        type: 'bar',
        barWidth: '60%',
        data: state.electricityData.map(item => item.usage),
        itemStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: '#667eea' },
            { offset: 1, color: '#764ba2' }
          ]),
          borderRadius: [4, 4, 0, 0]
        }
      }
    ]
  };

  chartInstance.setOption(option);
};

watch(() => state.electricityData, () => {
  nextTick(() => {
    initChart();
  });
}, { deep: true });

onMounted(async () => {
  console.log('App 已挂载，开始获取数据...');
  
  try {
    console.log('请求 /api/rooms...');
    const roomsResponse = await roomApi.getAllRooms();
    console.log('rooms 响应:', roomsResponse.data);
    
    if (roomsResponse.data.success) {
      state.rooms = roomsResponse.data.data.rooms;
      state.scenes = roomsResponse.data.data.scenes;
      
      console.log('房间数据:', state.rooms);
      console.log('场景数据:', state.scenes);
      
      if (state.rooms.length > 0 && !state.currentRoomId) {
        state.currentRoomId = state.rooms[0].id;
      }
    } else {
      console.error('获取房间数据失败:', roomsResponse.data.message);
    }

    console.log('请求 /api/electricity...');
    const electricityResponse = await electricityApi.getElectricityData();
    console.log('electricity 响应:', electricityResponse.data);
    
    if (electricityResponse.data.success) {
      state.electricityData = electricityResponse.data.data;
    }

    // 加载定时任务
    await loadTimers();

    // 启动状态刷新定时器
    startStatusRefresh();

    window.addEventListener('resize', () => {
      if (chartInstance) {
        chartInstance.resize();
      }
    });
    
    console.log('数据初始化完成');
  } catch (error) {
    console.error('初始化数据失败:', error);
    if (error.response) {
      console.error('响应状态:', error.response.status);
      console.error('响应数据:', error.response.data);
    }
  }
});

onUnmounted(() => {
  // 停止状态刷新定时器
  stopStatusRefresh();
});
</script>

<style scoped>
.app-container {
  display: flex;
  width: 100%;
  height: 100vh;
  transition: background-color 0.5s ease;
}

.sidebar {
  width: 320px;
  background: linear-gradient(180deg, #16213e 0%, #0f0f23 100%);
  display: flex;
  flex-direction: column;
  border-right: 1px solid #2a2a4a;
}

.sidebar-header {
  padding: 24px 20px;
  border-bottom: 1px solid #2a2a4a;
}

.sidebar-header h2 {
  color: #e0e0ff;
  font-size: 20px;
  font-weight: 600;
}

.nav-menu {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px 12px;
  border-bottom: 1px solid #2a2a4a;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  background: transparent;
  border: none;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.3s ease;
  text-align: left;
}

.nav-item:hover {
  background: rgba(102, 126, 234, 0.1);
}

.nav-item.is-active {
  background: linear-gradient(135deg, rgba(102, 126, 234, 0.2) 0%, rgba(118, 75, 162, 0.2) 100%);
  border: 1px solid rgba(102, 126, 234, 0.3);
}

.nav-icon {
  font-size: 20px;
}

.nav-label {
  color: #a0a0c0;
  font-size: 15px;
  font-weight: 500;
}

.nav-item.is-active .nav-label {
  color: #e0e0ff;
}

.floor-plan-wrapper {
  flex: 1;
  padding: 12px;
  overflow: hidden;
}

.main-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 24px 32px;
  background: rgba(0, 0, 0, 0.2);
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.room-title h1 {
  color: #e0e0ff;
  font-size: 28px;
  font-weight: 600;
}

.scene-buttons {
  display: flex;
  gap: 12px;
  align-items: center;
}

.scene-btn-wrapper {
  position: relative;
  display: flex;
  align-items: center;
}

.scene-btn-wrapper:hover .scene-actions {
  opacity: 1;
  pointer-events: auto;
}

.scene-btn {
  padding: 12px 24px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.3s ease;
  box-shadow: 0 4px 15px rgba(102, 126, 234, 0.3);
}

.scene-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(102, 126, 234, 0.4);
}

.scene-btn:active {
  transform: translateY(0);
}

.scene-btn.is-custom {
  background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
  box-shadow: 0 4px 15px rgba(240, 147, 251, 0.3);
}

.scene-btn.is-custom:hover {
  box-shadow: 0 6px 20px rgba(240, 147, 251, 0.4);
}

.scene-actions {
  position: absolute;
  top: -32px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  gap: 4px;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s;
  background: rgba(0, 0, 0, 0.8);
  padding: 4px 8px;
  border-radius: 6px;
}

.scene-actions::after {
  content: '';
  position: absolute;
  bottom: -6px;
  left: 50%;
  transform: translateX(-50%);
  border-left: 6px solid transparent;
  border-right: 6px solid transparent;
  border-top: 6px solid rgba(0, 0, 0, 0.8);
}

.action-btn {
  background: none;
  border: none;
  color: #a0a0c0;
  font-size: 14px;
  cursor: pointer;
  padding: 2px 6px;
  border-radius: 4px;
  transition: all 0.2s;
}

.action-btn:hover {
  background: rgba(102, 126, 234, 0.2);
  color: #667eea;
}

.action-delete:hover {
  background: rgba(245, 87, 108, 0.2);
  color: #f5576c;
}

.add-scene-btn {
  width: 40px;
  height: 40px;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(102, 126, 234, 0.2);
  border: 2px dashed rgba(102, 126, 234, 0.5);
  box-shadow: none;
}

.add-scene-btn:hover {
  background: rgba(102, 126, 234, 0.3);
  border-color: #667eea;
  transform: none;
  box-shadow: none;
}

.plus-icon {
  font-size: 20px;
  font-weight: 300;
  color: #667eea;
}

.device-area {
  flex: 1;
  display: flex;
  padding: 24px;
  gap: 24px;
  overflow: hidden;
}

.device-grid {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 24px;
  overflow-y: auto;
  padding-right: 8px;
}

.device-grid::-webkit-scrollbar {
  width: 6px;
}

.device-grid::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 3px;
}

.device-grid::-webkit-scrollbar-thumb {
  background: rgba(102, 126, 234, 0.3);
  border-radius: 3px;
}

.device-grid::-webkit-scrollbar-thumb:hover {
  background: rgba(102, 126, 234, 0.5);
}

.right-panel {
  width: 400px;
  display: flex;
  flex-direction: column;
  gap: 24px;
  overflow-y: auto;
  padding-right: 8px;
}

.right-panel::-webkit-scrollbar {
  width: 6px;
}

.right-panel::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 3px;
}

.right-panel::-webkit-scrollbar-thumb {
  background: rgba(102, 126, 234, 0.3);
  border-radius: 3px;
}

.timer-container {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 16px;
  padding: 20px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  display: flex;
  flex-direction: column;
}

.timer-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.timer-title {
  color: #c0c0e0;
  font-size: 16px;
  font-weight: 600;
}

.add-timer-btn {
  width: 32px;
  height: 32px;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(102, 126, 234, 0.2);
  border: 1px dashed rgba(102, 126, 234, 0.5);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s;
}

.add-timer-btn:hover {
  background: rgba(102, 126, 234, 0.3);
  border-color: #667eea;
}

.timer-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.timer-item {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 14px 16px;
  background: rgba(102, 126, 234, 0.08);
  border-radius: 10px;
  border: 1px solid rgba(102, 126, 234, 0.2);
  transition: all 0.2s;
}

.timer-item:hover {
  background: rgba(102, 126, 234, 0.15);
  border-color: rgba(102, 126, 234, 0.4);
}

.timer-item.disabled {
  opacity: 0.5;
}

.timer-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.timer-name {
  color: #e0e0ff;
  font-size: 14px;
  font-weight: 500;
}

.timer-details {
  display: flex;
  gap: 12px;
  align-items: center;
}

.timer-time {
  color: #667eea;
  font-size: 18px;
  font-weight: 600;
}

.timer-scene {
  color: #a0a0c0;
  font-size: 12px;
  background: rgba(255, 255, 255, 0.05);
  padding: 2px 8px;
  border-radius: 4px;
}

.timer-days {
  color: #8080a0;
  font-size: 12px;
}

.delete-timer-btn {
  background: none;
  border: none;
  color: #8080a0;
  font-size: 16px;
  cursor: pointer;
  padding: 4px;
  border-radius: 4px;
  transition: all 0.2s;
  opacity: 0;
}

.timer-item:hover .delete-timer-btn {
  opacity: 1;
}

.delete-timer-btn:hover {
  background: rgba(245, 87, 108, 0.2);
  color: #f5576c;
}

.timer-empty {
  color: #606080;
  font-size: 14px;
  text-align: center;
  padding: 20px;
}

.chart-container {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 16px;
  padding: 20px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  display: flex;
  flex-direction: column;
}

.chart-title {
  color: #c0c0e0;
  font-size: 16px;
  font-weight: 600;
  margin-bottom: 16px;
}

.chart {
  flex: 1;
  min-height: 250px;
}

/* ============================================ */
/* 顶部右侧布局 - 场景按钮 + 报警铃铛 */
/* ============================================ */

.header-right {
  display: flex;
  align-items: center;
  gap: 24px;
}

/* ============================================ */
/* 报警铃铛样式 */
/* ============================================ */

.alarm-bell-wrapper {
  position: relative;
}

.alarm-bell-btn {
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.3s ease;
  position: relative;
}

.alarm-bell-btn:hover {
  background: rgba(102, 126, 234, 0.2);
  border-color: rgba(102, 126, 234, 0.4);
}

.alarm-bell-btn.has-alarm {
  background: rgba(245, 87, 108, 0.15);
  border-color: rgba(245, 87, 108, 0.4);
  animation: bellPulse 2s infinite;
}

@keyframes bellPulse {
  0%, 100% {
    box-shadow: 0 0 0 0 rgba(245, 87, 108, 0.4);
  }
  50% {
    box-shadow: 0 0 0 8px rgba(245, 87, 108, 0);
  }
}

.bell-icon {
  font-size: 22px;
}

.alarm-bell-btn.has-alarm .bell-icon {
  animation: bellRing 0.5s ease-in-out infinite;
}

@keyframes bellRing {
  0%, 100% {
    transform: rotate(-5deg);
  }
  25% {
    transform: rotate(5deg);
  }
  50% {
    transform: rotate(-3deg);
  }
  75% {
    transform: rotate(3deg);
  }
}

.alarm-badge {
  position: absolute;
  top: -6px;
  right: -6px;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  background: linear-gradient(135deg, #f5576c 0%, #f093fb 100%);
  color: white;
  font-size: 11px;
  font-weight: 700;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 8px rgba(245, 87, 108, 0.4);
}

/* ============================================ */
/* 报警弹窗样式 */
/* ============================================ */

.alarm-modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 2000;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
}

.alarm-modal {
  width: 520px;
  max-height: 80vh;
  background: linear-gradient(180deg, #16213e 0%, #0f0f23 100%);
  border-radius: 16px;
  border: 1px solid rgba(102, 126, 234, 0.3);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.alarm-modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 16px 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(0, 0, 0, 0.2);
}

.alarm-modal-title {
  color: #e0e0ff;
  font-size: 18px;
  font-weight: 600;
}

.alarm-close-btn {
  width: 32px;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: none;
  border: none;
  color: #8080a0;
  font-size: 24px;
  cursor: pointer;
  border-radius: 8px;
  transition: all 0.2s;
}

.alarm-close-btn:hover {
  background: rgba(102, 126, 234, 0.2);
  color: #667eea;
}

.alarm-modal-body {
  flex: 1;
  overflow-y: auto;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* 滚动条样式 */
.alarm-modal-body::-webkit-scrollbar {
  width: 6px;
}

.alarm-modal-body::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 3px;
}

.alarm-modal-body::-webkit-scrollbar-thumb {
  background: rgba(102, 126, 234, 0.3);
  border-radius: 3px;
}

/* ============================================ */
/* 离线设备列表样式 */
/* ============================================ */

.offline-devices-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.section-title {
  color: #c0c0e0;
  font-size: 14px;
  font-weight: 600;
}

.reconnect-all-btn,
.refresh-logs-btn {
  padding: 6px 14px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
}

.reconnect-all-btn:hover,
.refresh-logs-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
}

.offline-device-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.offline-device-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px;
  background: rgba(245, 87, 108, 0.08);
  border: 1px solid rgba(245, 87, 108, 0.3);
  border-radius: 10px;
  transition: all 0.2s;
}

.offline-device-item:hover {
  background: rgba(245, 87, 108, 0.12);
  border-color: rgba(245, 87, 108, 0.5);
}

.offline-device-info {
  display: flex;
  align-items: center;
  gap: 12px;
}

.offline-device-icon-blinking {
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(245, 87, 108, 0.2);
  border-radius: 12px;
  animation: offlineIconBlink 1s ease-in-out infinite;
}

@keyframes offlineIconBlink {
  0%, 100% {
    background: rgba(245, 87, 108, 0.2);
    box-shadow: 0 0 0 0 rgba(245, 87, 108, 0.4);
  }
  50% {
    background: rgba(245, 87, 108, 0.4);
    box-shadow: 0 0 0 8px rgba(245, 87, 108, 0);
  }
}

.device-type-icon {
  font-size: 24px;
}

.offline-device-details {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.offline-device-name {
  color: #e0e0ff;
  font-size: 15px;
  font-weight: 600;
}

.offline-device-room,
.offline-device-duration {
  display: flex;
  gap: 4px;
  font-size: 12px;
}

.room-label,
.duration-label {
  color: #8080a0;
}

.room-name {
  color: #a0a0c0;
}

.duration-value {
  color: #f5576c;
  font-weight: 500;
}

.offline-device-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.reconnect-btn {
  padding: 8px 16px;
  background: linear-gradient(135deg, #22c55e 0%, #16a34a 100%);
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s;
}

.reconnect-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(34, 197, 94, 0.4);
}

/* ============================================ */
/* 无报警状态样式 */
/* ============================================ */

.no-alarm-section {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px 20px;
  background: rgba(34, 197, 94, 0.05);
  border: 1px solid rgba(34, 197, 94, 0.2);
  border-radius: 12px;
}

.no-alarm-icon {
  font-size: 48px;
  margin-bottom: 12px;
}

.no-alarm-text {
  color: #22c55e;
  font-size: 16px;
  font-weight: 500;
}

/* ============================================ */
/* 操作日志样式 */
/* ============================================ */

.logs-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  padding-top: 16px;
}

.logs-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 200px;
  overflow-y: auto;
  padding-right: 4px;
}

.logs-list::-webkit-scrollbar {
  width: 4px;
}

.logs-list::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 2px;
}

.logs-list::-webkit-scrollbar-thumb {
  background: rgba(102, 126, 234, 0.3);
  border-radius: 2px;
}

.log-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px;
  background: rgba(255, 255, 255, 0.03);
  border-radius: 8px;
  border-left: 3px solid transparent;
  transition: all 0.2s;
}

.log-item:hover {
  background: rgba(255, 255, 255, 0.06);
}

.log-item.log-online {
  border-left-color: #22c55e;
  background: rgba(34, 197, 94, 0.05);
}

.log-item.log-offline {
  border-left-color: #f5576c;
  background: rgba(245, 87, 108, 0.05);
}

.log-icon {
  font-size: 14px;
  margin-top: 1px;
}

.log-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.log-message {
  color: #c0c0e0;
  font-size: 13px;
}

.log-time {
  color: #606080;
  font-size: 11px;
}

.no-logs {
  color: #606080;
  font-size: 13px;
  text-align: center;
  padding: 20px;
}
</style>
