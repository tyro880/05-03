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
          <button
            v-for="scene in scenes"
            :key="scene.id"
            class="scene-btn"
            @click="executeScene(scene.id)"
          >
            {{ scene.name }}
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

        <!-- 右下角 ECharts 图表 -->
        <div class="chart-container">
          <div class="chart-title">📊 近7天用电量 (度)</div>
          <div ref="chartRef" class="chart"></div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch, nextTick, reactive } from 'vue';
import * as echarts from 'echarts';
import { roomApi, deviceApi, sceneApi, electricityApi } from './api';
import DeviceCard from './components/DeviceCard.vue';

// 响应式数据 - 使用 reactive 确保深层响应性
const state = reactive({
  rooms: [],
  scenes: [],
  currentRoomId: 'living-room',
  electricityData: []
});

const chartRef = ref(null);
let chartInstance = null;

// 计算属性：当前房间名称
const currentRoomName = computed(() => {
  const room = state.rooms.find(r => r.id === state.currentRoomId);
  return room ? room.name : '客厅';
});

// 计算属性：当前房间的设备
const currentRoomDevices = computed(() => {
  const room = state.rooms.find(r => r.id === state.currentRoomId);
  return room ? room.devices : [];
});

// 计算属性：容器背景色（根据灯光状态变化）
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

// 导出供模板使用
const rooms = computed(() => state.rooms);
const scenes = computed(() => state.scenes);
const currentRoomId = computed(() => state.currentRoomId);

// 获取房间图标
const getRoomIcon = (roomId) => {
  const icons = {
    'living-room': '🛋️',
    'bedroom': '🛏️'
  };
  return icons[roomId] || '🏠';
};

// 选择房间
const selectRoom = (roomId) => {
  console.log('切换房间:', roomId);
  state.currentRoomId = roomId;
};

// 控制设备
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

// 更新设备状态 - 使用 Vue 3 响应式方式
const updateDeviceState = (deviceId, newState) => {
  console.log('updateDeviceState - 设备ID:', deviceId, '新状态:', newState);
  
  for (const room of state.rooms) {
    const deviceIndex = room.devices.findIndex(d => d.id === deviceId);
    if (deviceIndex !== -1) {
      console.log('找到设备，更新状态');
      // 使用 Object.assign 确保响应性
      Object.assign(room.devices[deviceIndex], newState);
      console.log('更新后的设备:', room.devices[deviceIndex]);
      break;
    }
  }
};

// 执行场景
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

// 初始化 ECharts 图表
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

// 监听用电量数据变化，更新图表
watch(() => state.electricityData, () => {
  nextTick(() => {
    initChart();
  });
}, { deep: true });

// 页面加载时获取数据
onMounted(async () => {
  console.log('App 已挂载，开始获取数据...');
  
  try {
    // 获取房间和场景数据
    console.log('请求 /api/rooms...');
    const roomsResponse = await roomApi.getAllRooms();
    console.log('rooms 响应:', roomsResponse.data);
    
    if (roomsResponse.data.success) {
      // 使用响应式方式更新数据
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

    // 获取用电量数据
    console.log('请求 /api/electricity...');
    const electricityResponse = await electricityApi.getElectricityData();
    console.log('electricity 响应:', electricityResponse.data);
    
    if (electricityResponse.data.success) {
      state.electricityData = electricityResponse.data.data;
    }

    // 窗口大小变化时重新渲染图表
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

/* 左侧导航栏 */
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

/* 主内容区域 */
.main-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* 顶部头部 */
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

/* 设备区域 */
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

/* 图表容器 */
.chart-container {
  width: 400px;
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
