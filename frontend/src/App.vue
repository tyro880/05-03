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
import { ref, computed, onMounted, watch, nextTick } from 'vue';
import * as echarts from 'echarts';
import { roomApi, deviceApi, sceneApi, electricityApi } from './api';
import DeviceCard from './components/DeviceCard.vue';

// 响应式数据
const rooms = ref([]);
const scenes = ref([]);
const currentRoomId = ref('living-room');
const electricityData = ref([]);
const chartRef = ref(null);
let chartInstance = null;

// 计算属性：当前房间名称
const currentRoomName = computed(() => {
  const room = rooms.value.find(r => r.id === currentRoomId.value);
  return room ? room.name : '客厅';
});

// 计算属性：当前房间的设备
const currentRoomDevices = computed(() => {
  const room = rooms.value.find(r => r.id === currentRoomId.value);
  return room ? room.devices : [];
});

// 计算属性：容器背景色（根据灯光状态变化）
const containerStyle = computed(() => {
  const room = rooms.value.find(r => r.id === currentRoomId.value);
  if (!room) {
    return { backgroundColor: '#1a1a2e' };
  }

  // 找到所有灯光设备
  const lights = room.devices.filter(d => d.type === 'light');
  
  // 计算平均亮度
  if (lights.length === 0) {
    return { backgroundColor: '#1a1a2e' };
  }

  // 计算所有打开的灯的平均亮度
  const activeLights = lights.filter(l => l.status);
  if (activeLights.length === 0) {
    // 所有灯都关闭，显示暗色背景
    return { backgroundColor: '#1a1a2e' };
  }

  // 计算平均亮度
  const avgBrightness = activeLights.reduce((sum, light) => sum + light.brightness, 0) / activeLights.length;
  
  // 根据亮度计算背景色
  // 亮度 0% -> #1a1a2e (暗色)
  // 亮度 100% -> #2d2d44 (亮色)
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
  currentRoomId.value = roomId;
};

// 控制设备
const handleDeviceControl = async (deviceId, controlData) => {
  try {
    const response = await deviceApi.controlDevice(deviceId, controlData);
    if (response.data.success) {
      // 更新本地设备状态
      updateDeviceState(deviceId, response.data.data);
      console.log('设备控制成功:', response.data.message);
    }
  } catch (error) {
    console.error('设备控制失败:', error);
  }
};

// 更新设备状态
const updateDeviceState = (deviceId, newState) => {
  for (const room of rooms.value) {
    const deviceIndex = room.devices.findIndex(d => d.id === deviceId);
    if (deviceIndex !== -1) {
      room.devices[deviceIndex] = { ...room.devices[deviceIndex], ...newState };
      break;
    }
  }
};

// 执行场景
const executeScene = async (sceneId) => {
  try {
    const response = await sceneApi.executeScene(sceneId, currentRoomId.value);
    if (response.data.success) {
      // 更新所有受影响的设备状态
      const updatedDevices = response.data.data.updatedDevices;
      for (const device of updatedDevices) {
        updateDeviceState(device.id, device);
      }
      console.log('场景执行成功:', response.data.message);
    }
  } catch (error) {
    console.error('场景执行失败:', error);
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
      data: electricityData.value.map(item => item.date),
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
        data: electricityData.value.map(item => item.usage),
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
watch(electricityData, () => {
  nextTick(() => {
    initChart();
  });
});

// 页面加载时获取数据
onMounted(async () => {
  try {
    // 获取房间和场景数据
    const roomsResponse = await roomApi.getAllRooms();
    if (roomsResponse.data.success) {
      rooms.value = roomsResponse.data.data.rooms;
      scenes.value = roomsResponse.data.data.scenes;
      
      // 默认选择第一个房间
      if (rooms.value.length > 0 && !currentRoomId.value) {
        currentRoomId.value = rooms.value[0].id;
      }
    }

    // 获取用电量数据
    const electricityResponse = await electricityApi.getElectricityData();
    if (electricityResponse.data.success) {
      electricityData.value = electricityResponse.data.data;
    }

    // 窗口大小变化时重新渲染图表
    window.addEventListener('resize', () => {
      if (chartInstance) {
        chartInstance.resize();
      }
    });
  } catch (error) {
    console.error('初始化数据失败:', error);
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
