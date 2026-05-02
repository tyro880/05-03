<template>
  <div class="floor-plan-container" ref="containerRef">
    <canvas
      ref="canvasRef"
      class="floor-plan-canvas"
      @mousedown="handleMouseDown"
      @mousemove="handleMouseMove"
      @mouseup="handleMouseUp"
      @mouseleave="handleMouseUp"
    ></canvas>
    
    <!-- 设备快捷控制浮层 -->
    <div
      v-if="showQuickControl && selectedDevice"
      class="quick-control-overlay"
      @click.self="closeQuickControl"
    >
      <div class="quick-control-panel" :style="panelStyle">
        <div class="quick-control-header">
          <span class="device-icon">{{ getDeviceIcon(selectedDevice.type) }}</span>
          <span class="device-name">{{ selectedDevice.name }}</span>
          <button class="close-btn" @click="closeQuickControl">×</button>
        </div>
        
        <div class="quick-control-content">
          <!-- 灯光控制 -->
          <div v-if="selectedDevice.type === 'light'" class="control-section">
            <div class="control-row">
              <span class="control-label">开关</span>
              <div
                class="switch"
                :class="{ active: tempStatus }"
                @click="toggleStatus"
              >
                <div class="switch-slider"></div>
              </div>
            </div>
            <div class="control-row slider-row">
              <span class="control-label">亮度</span>
              <div class="slider-wrapper">
                <input
                  type="range"
                  min="0"
                  max="100"
                  :value="tempBrightness"
                  @input="handleBrightnessInput($event)"
                  @change="handleBrightnessChange"
                  class="custom-slider"
                  :style="brightnessSliderStyle"
                />
                <span class="value-display">{{ tempBrightness }}%</span>
              </div>
            </div>
          </div>
          
          <!-- 空调控制 -->
          <div v-if="selectedDevice.type === 'ac'" class="control-section">
            <div class="control-row">
              <span class="control-label">开关</span>
              <div
                class="switch"
                :class="{ active: tempStatus }"
                @click="toggleStatus"
              >
                <div class="switch-slider"></div>
              </div>
            </div>
            <div class="control-row temp-row">
              <span class="control-label">温度</span>
              <div class="temp-controls">
                <button class="temp-btn" @click="adjustTemp(-1)" :disabled="!tempStatus">−</button>
                <span class="temp-display">{{ tempTemperature }}°C</span>
                <button class="temp-btn" @click="adjustTemp(1)" :disabled="!tempStatus">+</button>
              </div>
            </div>
            <div class="control-row mode-row">
              <span class="control-label">模式</span>
              <div class="mode-buttons">
                <button
                  v-for="mode in acModes"
                  :key="mode.value"
                  class="mode-btn"
                  :class="{ active: tempMode === mode.value, disabled: !tempStatus }"
                  @click="setMode(mode.value)"
                  :disabled="!tempStatus"
                >
                  <span class="mode-icon">{{ mode.icon }}</span>
                  <span class="mode-label">{{ mode.label }}</span>
                </button>
              </div>
            </div>
          </div>
          
          <!-- 窗帘控制 -->
          <div v-if="selectedDevice.type === 'curtain'" class="control-section">
            <div class="control-row slider-row">
              <span class="control-label">开合度</span>
              <div class="slider-wrapper">
                <input
                  type="range"
                  min="0"
                  max="100"
                  :value="tempPosition"
                  @input="handlePositionInput($event)"
                  @change="handlePositionChange"
                  class="custom-slider"
                  :style="positionSliderStyle"
                />
                <span class="value-display">{{ getCurtainStatusLabel() }}</span>
              </div>
            </div>
            <div class="control-row quick-btns-row">
              <span class="control-label">快捷</span>
              <div class="quick-buttons">
                <button class="quick-btn" @click="setQuickPosition(0)">全关</button>
                <button class="quick-btn" @click="setQuickPosition(50)">半开</button>
                <button class="quick-btn" @click="setQuickPosition(100)">全开</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick, watch } from 'vue';
import { deviceApi } from '../api';

const props = defineProps({
  rooms: {
    type: Array,
    required: true
  },
  currentRoomId: {
    type: String,
    required: true
  }
});

const emit = defineEmits(['selectRoom', 'controlDevice']);

const containerRef = ref(null);
const canvasRef = ref(null);
let ctx = null;
let canvasWidth = 0;
let canvasHeight = 0;

// 交互状态
const isDragging = ref(false);
const draggedDevice = ref(null);
const dragOffset = ref({ x: 0, y: 0 });

// 快捷控制浮层状态
const showQuickControl = ref(false);
const selectedDevice = ref(null);
const selectedDeviceRoomId = ref(null);
const quickControlPosition = ref({ x: 0, y: 0 });

// 临时控制状态
const tempStatus = ref(false);
const tempBrightness = ref(0);
const tempTemperature = ref(26);
const tempMode = ref('cool');
const tempPosition = ref(50);

// 空调模式配置
const acModes = [
  { value: 'cool', label: '制冷', icon: '❄️' },
  { value: 'heat', label: '制热', icon: '🔥' },
  { value: 'fan', label: '送风', icon: '💨' },
  { value: 'dry', label: '除湿', icon: '💧' }
];

// 房间颜色配置
const roomColors = {
  'living-room': { fill: 'rgba(102, 126, 234, 0.3)', stroke: '#667eea', activeFill: 'rgba(102, 126, 234, 0.5)' },
  'bedroom': { fill: 'rgba(240, 147, 251, 0.3)', stroke: '#f093fb', activeFill: 'rgba(240, 147, 251, 0.5)' }
};

// 设备图标配置
const deviceIcons = {
  light: '💡',
  ac: '❄️',
  curtain: '📜'
};

// 计算属性：浮层样式
const panelStyle = computed(() => ({
  left: `${Math.min(quickControlPosition.value.x, canvasWidth - 280)}px`,
  top: `${Math.min(quickControlPosition.value.y, canvasHeight - 400)}px`
}));

const brightnessSliderStyle = computed(() => ({
  background: `linear-gradient(to right, #667eea 0%, #667eea ${tempBrightness.value}%, #3a3a5a ${tempBrightness.value}%, #3a3a5a 100%)`
}));

const positionSliderStyle = computed(() => ({
  background: `linear-gradient(to right, #667eea 0%, #667eea ${tempPosition.value}%, #3a3a5a ${tempPosition.value}%, #3a3a5a 100%)`
}));

// 初始化Canvas
const initCanvas = () => {
  if (!canvasRef.value || !containerRef.value) return;
  
  const container = containerRef.value;
  canvasWidth = container.clientWidth;
  canvasHeight = container.clientHeight;
  
  canvasRef.value.width = canvasWidth;
  canvasRef.value.height = canvasHeight;
  
  ctx = canvasRef.value.getContext('2d');
  
  drawFloorPlan();
};

// 绘制户型图
const drawFloorPlan = () => {
  if (!ctx) return;
  
  // 清空画布
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  
  // 绘制背景
  ctx.fillStyle = 'rgba(15, 15, 35, 0.8)';
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  
  // 绘制网格
  drawGrid();
  
  // 绘制房间
  const rooms = calculateRoomLayout();
  rooms.forEach(room => drawRoom(room));
  
  // 绘制设备
  props.rooms.forEach(room => {
    room.devices.forEach(device => {
      drawDevice(device, room.id);
    });
  });
};

// 绘制网格
const drawGrid = () => {
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  
  const gridSize = 40;
  
  for (let x = 0; x < canvasWidth; x += gridSize) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvasHeight);
    ctx.stroke();
  }
  
  for (let y = 0; y < canvasHeight; y += gridSize) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvasWidth, y);
    ctx.stroke();
  }
};

// 计算房间布局
const calculateRoomLayout = () => {
  const padding = 20;
  const roomGap = 15;
  const totalHeight = canvasHeight - padding * 2;
  const roomHeight = (totalHeight - roomGap) / 2;
  
  return [
    {
      id: 'living-room',
      name: '客厅',
      x: padding,
      y: padding,
      width: canvasWidth - padding * 2,
      height: roomHeight
    },
    {
      id: 'bedroom',
      name: '卧室',
      x: padding,
      y: padding + roomHeight + roomGap,
      width: canvasWidth - padding * 2,
      height: roomHeight
    }
  ];
};

// 绘制单个房间
const drawRoom = (room) => {
  const colors = roomColors[room.id] || roomColors['living-room'];
  const isActive = room.id === props.currentRoomId;
  
  // 绘制房间背景
  ctx.fillStyle = isActive ? colors.activeFill : colors.fill;
  ctx.strokeStyle = colors.stroke;
  ctx.lineWidth = isActive ? 3 : 2;
  
  // 圆角矩形
  const radius = 12;
  ctx.beginPath();
  ctx.roundRect(room.x, room.y, room.width, room.height, radius);
  ctx.fill();
  ctx.stroke();
  
  // 绘制房间名称
  ctx.fillStyle = '#e0e0ff';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(room.name, room.x + 15, room.y + 30);
  
  // 绘制房间图标
  ctx.font = '20px sans-serif';
  ctx.fillText(getRoomIcon(room.id), room.x + 15, room.y + 55);
};

// 绘制设备
const drawDevice = (device, roomId) => {
  const x = device.x || 100;
  const y = device.y || 100;
  const radius = 25;
  
  // 检查设备状态
  const isOnline = device.type === 'curtain' || device.status;
  const isDraggingThis = draggedDevice.value && draggedDevice.value.id === device.id;
  
  // 绘制设备背景圆
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  
  if (isDraggingThis) {
    ctx.fillStyle = 'rgba(102, 126, 234, 0.8)';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
  } else if (isOnline) {
    ctx.fillStyle = 'rgba(34, 197, 94, 0.8)';
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2;
  } else {
    ctx.fillStyle = 'rgba(128, 128, 160, 0.6)';
    ctx.strokeStyle = '#8080a0';
    ctx.lineWidth = 2;
  }
  
  ctx.fill();
  ctx.stroke();
  
  // 绘制设备图标
  ctx.font = '24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(deviceIcons[device.type] || '📱', x, y);
  
  // 绘制设备名称（小字体）
  ctx.font = '11px sans-serif';
  ctx.fillStyle = isOnline ? '#e0e0ff' : '#8080a0';
  ctx.fillText(device.name, x, y + radius + 15);
};

// 获取房间图标
const getRoomIcon = (roomId) => {
  const icons = {
    'living-room': '🛋️',
    'bedroom': '🛏️'
  };
  return icons[roomId] || '🏠';
};

// 获取设备图标
const getDeviceIcon = (deviceType) => {
  return deviceIcons[deviceType] || '📱';
};

// 鼠标事件处理
const handleMouseDown = (event) => {
  const rect = canvasRef.value.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  
  // 检查是否点击了设备
  const clickedDevice = findDeviceAt(x, y);
  
  if (clickedDevice) {
    // 检查是点击还是准备拖拽
    // 记录拖拽起始位置
    isDragging.value = true;
    draggedDevice.value = clickedDevice.device;
    selectedDeviceRoomId.value = clickedDevice.roomId;
    dragOffset.value = {
      x: x - (clickedDevice.device.x || 100),
      y: y - (clickedDevice.device.y || 100)
    };
  } else {
    // 检查是否点击了房间
    const clickedRoom = findRoomAt(x, y);
    if (clickedRoom) {
      emit('selectRoom', clickedRoom.id);
    }
  }
};

const handleMouseMove = (event) => {
  if (!isDragging.value || !draggedDevice.value) return;
  
  const rect = canvasRef.value.getBoundingClientRect();
  const x = event.clientX - rect.left - dragOffset.value.x;
  const y = event.clientY - rect.top - dragOffset.value.y;
  
  // 限制在Canvas范围内
  const clampedX = Math.max(30, Math.min(canvasWidth - 30, x));
  const clampedY = Math.max(30, Math.min(canvasHeight - 30, y));
  
  // 更新拖拽中的设备位置（本地临时）
  draggedDevice.value.x = clampedX;
  draggedDevice.value.y = clampedY;
  
  // 重新绘制
  drawFloorPlan();
};

const handleMouseUp = async (event) => {
  if (!isDragging.value) return;
  
  const rect = canvasRef.value.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  
  // 检查是拖拽还是点击
  const moveDistance = Math.sqrt(
    Math.pow(x - (draggedDevice.value?.x || 0) - dragOffset.value.x, 2) +
    Math.pow(y - (draggedDevice.value?.y || 0) - dragOffset.value.y, 2)
  );
  
  if (isDragging.value && draggedDevice.value && moveDistance > 5) {
    // 是拖拽操作，保存位置
    try {
      await deviceApi.updateDevicePosition(
        draggedDevice.value.id,
        draggedDevice.value.x,
        draggedDevice.value.y
      );
      console.log('设备位置已保存:', draggedDevice.value.id, draggedDevice.value.x, draggedDevice.value.y);
    } catch (error) {
      console.error('保存设备位置失败:', error);
    }
  } else if (draggedDevice.value && moveDistance <= 5) {
    // 是点击操作，打开快捷控制浮层
    openQuickControl(draggedDevice.value, selectedDeviceRoomId.value, x, y);
  }
  
  isDragging.value = false;
  draggedDevice.value = null;
  drawFloorPlan();
};

// 查找坐标处的设备
const findDeviceAt = (x, y) => {
  for (const room of props.rooms) {
    for (const device of room.devices) {
      const dx = x - (device.x || 100);
      const dy = y - (device.y || 100);
      const distance = Math.sqrt(dx * dx + dy * dy);
      
      if (distance <= 30) {
        return { device, roomId: room.id };
      }
    }
  }
  return null;
};

// 查找坐标处的房间
const findRoomAt = (x, y) => {
  const rooms = calculateRoomLayout();
  for (const room of rooms) {
    if (x >= room.x && x <= room.x + room.width &&
        y >= room.y && y <= room.y + room.height) {
      return room;
    }
  }
  return null;
};

// 打开快捷控制浮层
const openQuickControl = (device, roomId, x, y) => {
  selectedDevice.value = { ...device };
  selectedDeviceRoomId.value = roomId;
  quickControlPosition.value = { x: x + 20, y: y - 100 };
  
  // 初始化临时状态
  if (device.type === 'light') {
    tempStatus.value = device.status;
    tempBrightness.value = device.brightness;
  } else if (device.type === 'ac') {
    tempStatus.value = device.status;
    tempTemperature.value = device.temperature;
    tempMode.value = device.mode;
  } else if (device.type === 'curtain') {
    tempPosition.value = device.position;
  }
  
  showQuickControl.value = true;
};

// 关闭快捷控制浮层
const closeQuickControl = () => {
  showQuickControl.value = false;
  selectedDevice.value = null;
  selectedDeviceRoomId.value = null;
};

// 切换开关状态
const toggleStatus = () => {
  if (!selectedDevice.value) return;
  
  tempStatus.value = !tempStatus.value;
  
  // 发送控制命令
  emit('controlDevice', selectedDevice.value.id, { status: tempStatus.value });
};

// 亮度输入
const handleBrightnessInput = (event) => {
  tempBrightness.value = parseInt(event.target.value);
};

const handleBrightnessChange = () => {
  if (!selectedDevice.value) return;
  
  emit('controlDevice', selectedDevice.value.id, { brightness: tempBrightness.value });
};

// 温度调整
const adjustTemp = (delta) => {
  if (!selectedDevice.value) return;
  
  tempTemperature.value = Math.max(16, Math.min(30, tempTemperature.value + delta));
  
  emit('controlDevice', selectedDevice.value.id, { temperature: tempTemperature.value });
};

// 设置模式
const setMode = (mode) => {
  if (!selectedDevice.value) return;
  
  tempMode.value = mode;
  
  emit('controlDevice', selectedDevice.value.id, { mode });
};

// 窗帘位置输入
const handlePositionInput = (event) => {
  tempPosition.value = parseInt(event.target.value);
};

const handlePositionChange = () => {
  if (!selectedDevice.value) return;
  
  emit('controlDevice', selectedDevice.value.id, { position: tempPosition.value });
};

// 快捷设置窗帘位置
const setQuickPosition = (position) => {
  if (!selectedDevice.value) return;
  
  tempPosition.value = position;
  
  emit('controlDevice', selectedDevice.value.id, { position });
};

// 获取窗帘状态标签
const getCurtainStatusLabel = () => {
  const pos = tempPosition.value;
  if (pos === 0) return '全关';
  if (pos === 100) return '全开';
  if (pos === 50) return '半开';
  return `${pos}%`;
};

// 监听房间数据变化，重绘
watch(() => props.rooms, () => {
  nextTick(() => {
    drawFloorPlan();
  });
}, { deep: true });

watch(() => props.currentRoomId, () => {
  nextTick(() => {
    drawFloorPlan();
  });
});

// 窗口大小变化处理
const handleResize = () => {
  nextTick(() => {
    initCanvas();
  });
};

onMounted(() => {
  nextTick(() => {
    initCanvas();
  });
  
  window.addEventListener('resize', handleResize);
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
});
</script>

<style scoped>
.floor-plan-container {
  width: 100%;
  height: 100%;
  position: relative;
  background: linear-gradient(180deg, #16213e 0%, #0f0f23 100%);
}

.floor-plan-canvas {
  width: 100%;
  height: 100%;
  cursor: pointer;
}

/* 快捷控制浮层 */
.quick-control-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 1000;
  background: rgba(0, 0, 0, 0.3);
}

.quick-control-panel {
  position: absolute;
  background: rgba(22, 33, 62, 0.98);
  border-radius: 16px;
  border: 1px solid rgba(102, 126, 234, 0.3);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
  min-width: 260px;
  max-width: 280px;
}

.quick-control-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 16px 20px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.device-icon {
  font-size: 24px;
}

.device-name {
  flex: 1;
  color: #e0e0ff;
  font-size: 16px;
  font-weight: 600;
}

.close-btn {
  background: none;
  border: none;
  color: #8080a0;
  font-size: 24px;
  cursor: pointer;
  padding: 0;
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  transition: all 0.2s;
}

.close-btn:hover {
  background: rgba(102, 126, 234, 0.2);
  color: #667eea;
}

.quick-control-content {
  padding: 16px 20px;
}

.control-section {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.control-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.control-label {
  color: #a0a0c0;
  font-size: 14px;
  min-width: 50px;
}

/* 开关按钮 */
.switch {
  width: 48px;
  height: 26px;
  background: #3a3a5a;
  border-radius: 13px;
  position: relative;
  cursor: pointer;
  transition: background-color 0.3s ease;
}

.switch.active {
  background: linear-gradient(90deg, #667eea 0%, #764ba2 100%);
}

.switch-slider {
  width: 20px;
  height: 20px;
  background: white;
  border-radius: 50%;
  position: absolute;
  top: 3px;
  left: 3px;
  transition: transform 0.3s ease;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
}

.switch.active .switch-slider {
  transform: translateX(22px);
}

/* 滑块控制 */
.slider-row {
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;
}

.slider-wrapper {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
}

.custom-slider {
  flex: 1;
  height: 8px;
  border-radius: 4px;
  outline: none;
  -webkit-appearance: none;
  appearance: none;
  cursor: pointer;
}

.custom-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 18px;
  height: 18px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 50%;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(102, 126, 234, 0.5);
  transition: transform 0.2s ease;
}

.custom-slider::-webkit-slider-thumb:hover {
  transform: scale(1.1);
}

.custom-slider::-moz-range-thumb {
  width: 18px;
  height: 18px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 50%;
  cursor: pointer;
  border: none;
  box-shadow: 0 2px 8px rgba(102, 126, 234, 0.5);
}

.value-display {
  color: #667eea;
  font-size: 14px;
  font-weight: 600;
  min-width: 45px;
  text-align: right;
}

/* 温度控制 */
.temp-row {
  justify-content: space-between;
}

.temp-controls {
  display: flex;
  align-items: center;
  gap: 16px;
}

.temp-btn {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  border: 2px solid rgba(102, 126, 234, 0.3);
  background: rgba(102, 126, 234, 0.1);
  color: #667eea;
  font-size: 20px;
  font-weight: 300;
  cursor: pointer;
  transition: all 0.3s ease;
  display: flex;
  align-items: center;
  justify-content: center;
}

.temp-btn:hover:not(:disabled) {
  background: rgba(102, 126, 234, 0.2);
  border-color: #667eea;
}

.temp-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.temp-display {
  color: #e0e0ff;
  font-size: 24px;
  font-weight: 700;
  min-width: 60px;
  text-align: center;
}

/* 模式控制 */
.mode-row {
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
}

.mode-buttons {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.mode-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 10px 8px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.3s ease;
}

.mode-btn:hover:not(.disabled) {
  background: rgba(102, 126, 234, 0.1);
  border-color: rgba(102, 126, 234, 0.3);
}

.mode-btn.active {
  background: linear-gradient(135deg, rgba(102, 126, 234, 0.2) 0%, rgba(118, 75, 162, 0.15) 100%);
  border-color: #667eea;
}

.mode-btn.disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.mode-icon {
  font-size: 16px;
}

.mode-label {
  color: #a0a0c0;
  font-size: 10px;
}

.mode-btn.active .mode-label {
  color: #667eea;
}

/* 快捷按钮 */
.quick-btns-row {
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
}

.quick-buttons {
  width: 100%;
  display: flex;
  gap: 10px;
}

.quick-btn {
  flex: 1;
  padding: 8px 12px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 6px;
  color: #a0a0c0;
  font-size: 13px;
  cursor: pointer;
  transition: all 0.3s ease;
  text-align: center;
}

.quick-btn:hover {
  background: rgba(102, 126, 234, 0.1);
  border-color: rgba(102, 126, 234, 0.3);
  color: #667eea;
}
</style>
