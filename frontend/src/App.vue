<template>
  <div class="app-container" :style="containerStyle">
    <!-- 左侧房间导航 -->
    <div class="sidebar">
      <div class="sidebar-header">
        <h2>🏠 智能家居</h2>
      </div>
      <div class="room-list">
        <div
          v-for="room in rooms"
          :key="room.id"
          class="room-item"
          :class="{ active: currentRoomId === room.id }"
          @click="selectRoom(room.id)"
        >
          <span class="room-icon">{{ getRoomIcon(room.id) }}</span>
          <span class="room-name">{{ room.name }}</span>
        </div>
      </div>
    </div>

    <!-- 主内容区域 -->
    <div class="main-content">
      <!-- 顶部场景按钮 -->
      <div class="header">
        <div class="room-title">
          <h1>{{ currentRoomName }}</h1>
        </div>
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
      </div>

      <!-- 设备卡片区域 -->
      <div class="device-area">
        <div class="device-grid">
          <DeviceCard
            v-for="device in currentRoomDevices"
            :key="device.id"
            :device="device"
            @control="handleDeviceControl"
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
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch, nextTick, reactive } from 'vue';
import * as echarts from 'echarts';
import { roomApi, deviceApi, sceneApi, electricityApi, timerApi } from './api';
import DeviceCard from './components/DeviceCard.vue';
import SceneFormModal from './components/SceneFormModal.vue';
import TimerFormModal from './components/TimerFormModal.vue';

const state = reactive({
  rooms: [],
  scenes: [],
  currentRoomId: 'living-room',
  electricityData: [],
  timers: []
});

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
</script>

<style scoped>
.app-container {
  display: flex;
  width: 100%;
  height: 100vh;
  transition: background-color 0.5s ease;
}

.sidebar {
  width: 240px;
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

.room-list {
  padding: 16px 12px;
  flex: 1;
}

.room-item {
  display: flex;
  align-items: center;
  padding: 14px 16px;
  margin-bottom: 8px;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.3s ease;
}

.room-item:hover {
  background: rgba(102, 126, 234, 0.1);
}

.room-item.active {
  background: linear-gradient(90deg, rgba(102, 126, 234, 0.2) 0%, rgba(118, 75, 162, 0.1) 100%);
  border-left: 3px solid #667eea;
}

.room-icon {
  font-size: 24px;
  margin-right: 12px;
}

.room-name {
  color: #c0c0e0;
  font-size: 16px;
  font-weight: 500;
}

.room-item.active .room-name {
  color: #e0e0ff;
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
</style>
