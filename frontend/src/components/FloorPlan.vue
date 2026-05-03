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

const emit = defineEmits(['select-room', 'control-device']);

const containerRef = ref(null);
const canvasRef = ref(null);
let ctx = null;
let canvasWidth = 0;
let canvasHeight = 0;

// 交互状态
const isDragging = ref(false);
const draggedDevice = ref(null);
const draggedDeviceRoomId = ref(null);
const dragOffset = ref({ x: 0, y: 0 });
const dragStartPos = ref({ x: 0, y: 0 });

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

// 缓存的房间布局
let cachedRoomLayout = [];

// 闪烁状态 - 用于离线设备闪烁效果
const blinkState = ref(true);
let blinkTimer = null;
const BLINK_INTERVAL = 500; // 闪烁间隔，毫秒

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
  
  // 计算房间布局并缓存
  cachedRoomLayout = calculateRoomLayout();
  
  // 确保所有设备都有相对坐标
  ensureDeviceRelativePositions();
  
  drawFloorPlan();
};

// 确保设备有相对坐标
const ensureDeviceRelativePositions = () => {
  props.rooms.forEach(room => {
    const roomLayout = cachedRoomLayout.find(r => r.id === room.id);
    if (!roomLayout) return;
    
    const devices = room.devices;
    const devicesWithoutPos = devices.filter(d => d.relativeX === undefined || d.relativeY === undefined);
    
    if (devicesWithoutPos.length > 0) {
      // 为没有相对坐标的设备生成默认位置
      const totalDevices = devices.length;
      const cols = Math.ceil(Math.sqrt(totalDevices));
      
      devices.forEach((device, index) => {
        if (device.relativeX === undefined || device.relativeY === undefined) {
          const row = Math.floor(index / cols);
          const col = index % cols;
          
          // 计算相对坐标（0.1-0.9范围，留出边距）
          const relativeX = 0.15 + (col / Math.max(cols - 1, 1)) * 0.7;
          const relativeY = 0.25 + (row / Math.max(Math.ceil(totalDevices / cols) - 1, 1)) * 0.55;
          
          device.relativeX = Math.max(0.1, Math.min(0.9, relativeX));
          device.relativeY = Math.max(0.15, Math.min(0.85, relativeY));
        }
      });
    }
  });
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

// 相对坐标转绝对坐标
const relativeToAbsolute = (roomLayout, relativeX, relativeY) => {
  // 设备图标半径和边距
  const deviceRadius = 25;
  const margin = deviceRadius + 10;
  
  // 计算有效绘制区域（减去边距）
  const effectiveX = roomLayout.x + margin;
  const effectiveY = roomLayout.y + margin;
  const effectiveWidth = roomLayout.width - margin * 2;
  const effectiveHeight = roomLayout.height - margin * 2;
  
  return {
    x: effectiveX + relativeX * effectiveWidth,
    y: effectiveY + relativeY * effectiveHeight
  };
};

// 绝对坐标转相对坐标
const absoluteToRelative = (roomLayout, absoluteX, absoluteY) => {
  const deviceRadius = 25;
  const margin = deviceRadius + 10;
  
  const effectiveX = roomLayout.x + margin;
  const effectiveY = roomLayout.y + margin;
  const effectiveWidth = roomLayout.width - margin * 2;
  const effectiveHeight = roomLayout.height - margin * 2;
  
  // 限制在0-1范围内
  let relativeX = (absoluteX - effectiveX) / effectiveWidth;
  let relativeY = (absoluteY - effectiveY) / effectiveHeight;
  
  // 确保在有效范围内
  relativeX = Math.max(0, Math.min(1, relativeX));
  relativeY = Math.max(0, Math.min(1, relativeY));
  
  return { relativeX, relativeY };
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
  cachedRoomLayout.forEach(room => drawRoom(room));
  
  // 绘制设备 - 按roomId过滤，每个房间只绘制自己的设备
  props.rooms.forEach(room => {
    const roomLayout = cachedRoomLayout.find(r => r.id === room.id);
    if (!roomLayout) return;
    
    room.devices.forEach(device => {
      drawDevice(device, roomLayout);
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
const drawDevice = (device, roomLayout) => {
  // 检查是否是正在拖拽的设备
  let absX, absY;
  
  if (isDragging.value && draggedDevice.value && draggedDevice.value.id === device.id) {
    // 使用拖拽中的临时位置
    absX = draggedDevice.value.tempX || device.x;
    absY = draggedDevice.value.tempY || device.y;
  } else {
    // 将相对坐标转换为绝对坐标
    const relX = device.relativeX !== undefined ? device.relativeX : 0.5;
    const relY = device.relativeY !== undefined ? device.relativeY : 0.5;
    const absPos = relativeToAbsolute(roomLayout, relX, relY);
    absX = absPos.x;
    absY = absPos.y;
  }
  
  const radius = 25;
  
  // 检查设备在线状态（从后端心跳机制获取）
  // device.online 为 false 时表示离线，undefined 或 true 表示在线
  const isDeviceOnline = device.online !== false;
  const isDraggingThis = isDragging.value && draggedDevice.value && draggedDevice.value.id === device.id;
  
  // 绘制设备背景圆
  ctx.beginPath();
  ctx.arc(absX, absY, radius, 0, Math.PI * 2);
  
  if (isDraggingThis) {
    ctx.fillStyle = 'rgba(102, 126, 234, 0.8)';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
  } else if (isDeviceOnline) {
    // 在线设备：绿色
    ctx.fillStyle = 'rgba(34, 197, 94, 0.8)';
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2;
  } else {
    // 离线设备：红色，带闪烁效果
    // 闪烁时在亮红色和暗红色之间切换
    if (blinkState.value) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.8)';
      ctx.strokeStyle = '#ef4444';
    } else {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.4)';
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.5)';
    }
    ctx.lineWidth = 3;
  }
  
  ctx.fill();
  ctx.stroke();
  
  // 离线设备额外绘制一个闪烁的外圈
  if (!isDeviceOnline && blinkState.value) {
    ctx.beginPath();
    ctx.arc(absX, absY, radius + 5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.3)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  
  // 绘制设备图标
  ctx.font = '24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(deviceIcons[device.type] || '📱', absX, absY);
  
  // 绘制设备名称（小字体）
  ctx.font = '11px sans-serif';
  ctx.fillStyle = isDeviceOnline ? '#e0e0ff' : '#fca5a5';
  ctx.fillText(device.name, absX, absY + radius + 15);
  
  // 离线设备显示"离线"标签
  if (!isDeviceOnline) {
    ctx.font = 'bold 9px sans-serif';
    ctx.fillStyle = '#ef4444';
    ctx.fillText('[离线]', absX, absY + radius + 28);
  }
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
  
  // 记录点击起始位置
  dragStartPos.value = { x, y };
  
  // 检查是否点击了设备
  const clickedDevice = findDeviceAt(x, y);
  
  if (clickedDevice) {
    isDragging.value = true;
    draggedDevice.value = { ...clickedDevice.device };
    draggedDeviceRoomId.value = clickedDevice.roomId;
    
    // 获取设备当前绝对位置
    const roomLayout = cachedRoomLayout.find(r => r.id === clickedDevice.roomId);
    if (roomLayout) {
      const relX = clickedDevice.device.relativeX !== undefined ? clickedDevice.device.relativeX : 0.5;
      const relY = clickedDevice.device.relativeY !== undefined ? clickedDevice.device.relativeY : 0.5;
      const absPos = relativeToAbsolute(roomLayout, relX, relY);
      
      draggedDevice.value.tempX = absPos.x;
      draggedDevice.value.tempY = absPos.y;
      
      dragOffset.value = {
        x: x - absPos.x,
        y: y - absPos.y
      };
    }
  } else {
    // 检查是否点击了房间
    const clickedRoom = findRoomAt(x, y);
    if (clickedRoom) {
      emit('select-room', clickedRoom.id);
    }
  }
};

const handleMouseMove = (event) => {
  if (!isDragging.value || !draggedDevice.value) return;
  
  const rect = canvasRef.value.getBoundingClientRect();
  let x = event.clientX - rect.left - dragOffset.value.x;
  let y = event.clientY - rect.top - dragOffset.value.y;
  
  // 限制在所属房间范围内
  const roomLayout = cachedRoomLayout.find(r => r.id === draggedDeviceRoomId.value);
  if (roomLayout) {
    const deviceRadius = 25;
    const margin = deviceRadius + 10;
    
    const minX = roomLayout.x + margin;
    const maxX = roomLayout.x + roomLayout.width - margin;
    const minY = roomLayout.y + margin;
    const maxY = roomLayout.y + roomLayout.height - margin;
    
    x = Math.max(minX, Math.min(maxX, x));
    y = Math.max(minY, Math.min(maxY, y));
  }
  
  // 更新拖拽中的临时位置
  draggedDevice.value.tempX = x;
  draggedDevice.value.tempY = y;
  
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
    Math.pow(x - dragStartPos.value.x, 2) +
    Math.pow(y - dragStartPos.value.y, 2)
  );
  
  if (draggedDevice.value && moveDistance > 5) {
    // 是拖拽操作，保存位置
    const roomLayout = cachedRoomLayout.find(r => r.id === draggedDeviceRoomId.value);
    
    if (roomLayout) {
      // 将绝对坐标转换为相对坐标
      const { relativeX, relativeY } = absoluteToRelative(
        roomLayout,
        draggedDevice.value.tempX,
        draggedDevice.value.tempY
      );
      
      try {
        // 保存到后端 - 我们需要更新原始设备对象的相对坐标
        // 首先找到原始设备
        const room = props.rooms.find(r => r.id === draggedDeviceRoomId.value);
        if (room) {
          const originalDevice = room.devices.find(d => d.id === draggedDevice.value.id);
          if (originalDevice) {
            // 更新相对坐标
            originalDevice.relativeX = relativeX;
            originalDevice.relativeY = relativeY;
            
            // 调用API保存位置（使用相对坐标）
            await deviceApi.updateDevicePosition(
              draggedDevice.value.id,
              relativeX,
              relativeY
            );
            console.log('设备位置已保存:', draggedDevice.value.id, 'relativeX:', relativeX, 'relativeY:', relativeY);
          }
        }
      } catch (error) {
        console.error('保存设备位置失败:', error);
      }
    }
  } else if (draggedDevice.value && moveDistance <= 5) {
    // 是点击操作，打开快捷控制浮层
    openQuickControl(draggedDevice.value, draggedDeviceRoomId.value, x, y);
  }
  
  isDragging.value = false;
  draggedDevice.value = null;
  draggedDeviceRoomId.value = null;
  drawFloorPlan();
};

// 查找坐标处的设备
const findDeviceAt = (x, y) => {
  for (const room of props.rooms) {
    const roomLayout = cachedRoomLayout.find(r => r.id === room.id);
    if (!roomLayout) continue;
    
    for (const device of room.devices) {
      // 检查是否是正在拖拽的设备
      let absX, absY;
      
      if (isDragging.value && draggedDevice.value && draggedDevice.value.id === device.id) {
        absX = draggedDevice.value.tempX;
        absY = draggedDevice.value.tempY;
      } else {
        // 转换相对坐标到绝对坐标
        const relX = device.relativeX !== undefined ? device.relativeX : 0.5;
        const relY = device.relativeY !== undefined ? device.relativeY : 0.5;
        const absPos = relativeToAbsolute(roomLayout, relX, relY);
        absX = absPos.x;
        absY = absPos.y;
      }
      
      const dx = x - absX;
      const dy = y - absY;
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
  for (const room of cachedRoomLayout) {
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
  emit('control-device', selectedDevice.value.id, { status: tempStatus.value });
};

// 亮度输入
const handleBrightnessInput = (event) => {
  tempBrightness.value = parseInt(event.target.value);
};

const handleBrightnessChange = () => {
  if (!selectedDevice.value) return;
  
  emit('control-device', selectedDevice.value.id, { brightness: tempBrightness.value });
};

// 温度调整
const adjustTemp = (delta) => {
  if (!selectedDevice.value) return;
  
  tempTemperature.value = Math.max(16, Math.min(30, tempTemperature.value + delta));
  
  emit('control-device', selectedDevice.value.id, { temperature: tempTemperature.value });
};

// 设置模式
const setMode = (mode) => {
  if (!selectedDevice.value) return;
  
  tempMode.value = mode;
  
  emit('control-device', selectedDevice.value.id, { mode });
};

// 窗帘位置输入
const handlePositionInput = (event) => {
  tempPosition.value = parseInt(event.target.value);
};

const handlePositionChange = () => {
  if (!selectedDevice.value) return;
  
  emit('control-device', selectedDevice.value.id, { position: tempPosition.value });
};

// 快捷设置窗帘位置
const setQuickPosition = (position) => {
  if (!selectedDevice.value) return;
  
  tempPosition.value = position;
  
  emit('control-device', selectedDevice.value.id, { position });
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
    ensureDeviceRelativePositions();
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

// 启动闪烁定时器
const startBlinkTimer = () => {
  if (blinkTimer) {
    clearInterval(blinkTimer);
  }
  
  blinkTimer = setInterval(() => {
    blinkState.value = !blinkState.value;
    // 有离线设备时才需要重绘
    const hasOfflineDevices = props.rooms.some(room => 
      room.devices.some(device => device.online === false)
    );
    if (hasOfflineDevices) {
      drawFloorPlan();
    }
  }, BLINK_INTERVAL);
};

// 停止闪烁定时器
const stopBlinkTimer = () => {
  if (blinkTimer) {
    clearInterval(blinkTimer);
    blinkTimer = null;
  }
};

onMounted(() => {
  nextTick(() => {
    initCanvas();
  });
  
  window.addEventListener('resize', handleResize);
  
  // 启动闪烁定时器
  startBlinkTimer();
});

onUnmounted(() => {
  window.removeEventListener('resize', handleResize);
  
  // 停止闪烁定时器
  stopBlinkTimer();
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
