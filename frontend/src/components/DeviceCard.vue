<template>
  <div 
    class="device-card" 
    :class="[
      `device-${device.type}`,
      { 'card-disabled': device.type === 'light' && !device.status },
      { 'device-offline': !isDeviceOnline }
    ]"
  >
    <!-- 卡片头部 -->
    <div class="card-header">
      <div class="device-info">
        <span class="device-icon" :class="{ 'icon-offline': !isDeviceOnline }">{{ deviceIcon }}</span>
        <div class="device-name-group">
          <span class="device-name">{{ device.name }}</span>
          <div class="device-status-row">
            <span class="device-type-label">{{ deviceTypeLabel }}</span>
            <!-- 离线标签 -->
            <span v-if="!isDeviceOnline" class="offline-badge">
              🔴 设备离线
            </span>
          </div>
        </div>
      </div>
      
      <!-- 开关按钮（灯光和空调有开关） -->
      <div class="header-right-actions">
        <div v-if="device.type === 'light' || device.type === 'ac'" class="switch-container">
          <div
            class="switch"
            :class="{ active: device.status, 'switch-disabled': !isDeviceOnline }"
            @click="handleToggleStatus"
          >
            <div class="switch-slider"></div>
          </div>
        </div>
        
        <!-- 模拟离线按钮（测试用） -->
        <button
          class="simulate-btn"
          :class="{ 'simulate-offline': !isDeviceOnline }"
          @click="handleSimulateToggle"
          :title="isDeviceOnline ? '模拟设备离线' : '模拟设备恢复在线'"
        >
          <span v-if="isDeviceOnline">🔌 模拟离线</span>
          <span v-else>🔄 恢复在线</span>
        </button>
      </div>
    </div>

    <!-- 灯光控制区域 -->
    <div v-if="device.type === 'light'" class="control-area" :class="{ 'control-disabled': !isDeviceOnline }">
      <div class="brightness-control">
        <div class="control-label">
          <span>💡 亮度</span>
          <span class="value">{{ device.brightness }}%</span>
        </div>
        <input
          type="range"
          min="0"
          max="100"
          :value="tempBrightness"
          @input="handleBrightnessInput($event)"
          @change="handleBrightnessChange"
          class="slider brightness-slider"
          :style="sliderStyle"
          :disabled="!isDeviceOnline"
        />
        <div class="brightness-preview">
          <div
            class="light-bulb"
            :style="lightBulbStyle"
          ></div>
        </div>
      </div>
    </div>

    <!-- 空调控制区域 -->
    <div v-if="device.type === 'ac'" class="control-area" :class="{ 'control-disabled': !isDeviceOnline }">
      <!-- 温度控制 -->
      <div class="temperature-control">
        <div class="control-label">
          <span>🌡️ 温度设定</span>
          <span class="value">{{ device.temperature }}°C</span>
        </div>
        <div class="temperature-adjust">
          <button class="temp-btn" @click="handleTempAdjust(-1)" :disabled="!device.status || !isDeviceOnline">
            <span>−</span>
          </button>
          <div class="temp-display">
            <span class="temp-value">{{ device.temperature }}</span>
            <span class="temp-unit">°C</span>
          </div>
          <button class="temp-btn" @click="handleTempAdjust(1)" :disabled="!device.status || !isDeviceOnline">
            <span>+</span>
          </button>
        </div>
      </div>

      <!-- 模式选择 -->
      <div class="mode-control">
        <div class="control-label">
          <span>🔄 运行模式</span>
        </div>
        <div class="mode-buttons">
          <button
            v-for="mode in acModes"
            :key="mode.value"
            class="mode-btn"
            :class="[
              { active: device.mode === mode.value },
              { disabled: !device.status || !isDeviceOnline }
            ]"
            @click="handleModeChange(mode.value)"
            :disabled="!device.status || !isDeviceOnline"
          >
            <span class="mode-icon">{{ mode.icon }}</span>
            <span class="mode-name">{{ mode.label }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- 窗帘控制区域 -->
    <div v-if="device.type === 'curtain'" class="control-area" :class="{ 'control-disabled': !isDeviceOnline }">
      <div class="curtain-control">
        <div class="control-label">
          <span>📜 开合程度</span>
          <span class="value">{{ curtainStatusLabel }}</span>
        </div>
        
        <!-- 窗帘可视化 - SVG版本 -->
        <div class="curtain-visual">
          <svg
            class="curtain-svg"
            viewBox="0 0 220 140"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <!-- 窗户背景渐变 -->
              <linearGradient id="windowBg" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" style="stop-color:#87ceeb;stop-opacity:0.9" />
                <stop offset="30%" style="stop-color:#6bb3ff;stop-opacity:0.9" />
                <stop offset="60%" style="stop-color:#4a9eff;stop-opacity:0.9" />
                <stop offset="100%" style="stop-color:#2d7dd2;stop-opacity:0.9" />
              </linearGradient>
              
              <!-- 窗户高光 -->
              <radialGradient id="windowHighlight" cx="50%" cy="20%" r="50%">
                <stop offset="0%" style="stop-color:#ffffff;stop-opacity:0.3" />
                <stop offset="100%" style="stop-color:#ffffff;stop-opacity:0" />
              </radialGradient>
              
              <!-- 窗帘主颜色渐变 -->
              <linearGradient id="curtainFabric" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" style="stop-color:#fff8dc" />
                <stop offset="20%" style="stop-color:#faf0e6" />
                <stop offset="50%" style="stop-color:#f5f5dc" />
                <stop offset="80%" style="stop-color:#faf0e6" />
                <stop offset="100%" style="stop-color:#fff8dc" />
              </linearGradient>
              
              <!-- 窗帘左侧阴影渐变 -->
              <linearGradient id="curtainLeftShade" x1="100%" y1="0%" x2="0%" y2="0%">
                <stop offset="0%" style="stop-color:#000000;stop-opacity:0.25" />
                <stop offset="40%" style="stop-color:#000000;stop-opacity:0.1" />
                <stop offset="100%" style="stop-color:#000000;stop-opacity:0" />
              </linearGradient>
              
              <!-- 窗帘右侧阴影渐变 -->
              <linearGradient id="curtainRightShade" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" style="stop-color:#000000;stop-opacity:0.25" />
                <stop offset="40%" style="stop-color:#000000;stop-opacity:0.1" />
                <stop offset="100%" style="stop-color:#000000;stop-opacity:0" />
              </linearGradient>
              
              <!-- 窗帘高光渐变 -->
              <linearGradient id="curtainHighlight" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" style="stop-color:#ffffff;stop-opacity:0.15" />
                <stop offset="50%" style="stop-color:#ffffff;stop-opacity:0.05" />
                <stop offset="100%" style="stop-color:#000000;stop-opacity:0.05" />
              </linearGradient>
              
              <!-- 层叠层阴影 - 用于收起时 -->
              <linearGradient id="foldShade" x1="100%" y1="0%" x2="0%" y2="0%">
                <stop offset="0%" style="stop-color:#000000;stop-opacity:0.3" />
                <stop offset="100%" style="stop-color:#000000;stop-opacity:0" />
              </linearGradient>
              
              <linearGradient id="foldShadeRight" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" style="stop-color:#000000;stop-opacity:0.3" />
                <stop offset="100%" style="stop-color:#000000;stop-opacity:0" />
              </linearGradient>
              
              <!-- 缝隙透光效果 -->
              <linearGradient id="gapLight" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" style="stop-color:#87ceeb;stop-opacity:0.6" />
                <stop offset="50%" style="stop-color:#e0f0ff;stop-opacity:0.9" />
                <stop offset="100%" style="stop-color:#87ceeb;stop-opacity:0.6" />
              </linearGradient>
              
              <!-- 罗马杆渐变 -->
              <linearGradient id="rodGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" style="stop-color:#cd853f" />
                <stop offset="40%" style="stop-color:#8b4513" />
                <stop offset="100%" style="stop-color:#5a3510" />
              </linearGradient>
              
              <!-- 挂环 -->
              <radialGradient id="ringGradient" cx="50%" cy="30%" r="60%">
                <stop offset="0%" style="stop-color:#e8e8e8" />
                <stop offset="100%" style="stop-color:#a0a0a0" />
              </radialGradient>
              
              <!-- 裁剪路径 -->
              <clipPath id="leftCurtainClip">
                <rect :x="-110" y="10" :width="curtainClipWidth" height="120" rx="0" />
              </clipPath>
              
              <clipPath id="rightCurtainClip">
                <rect :x="110" y="10" :width="curtainClipWidth" height="120" rx="0" />
              </clipPath>
            </defs>
            
            <!-- 窗户背景 -->
            <rect x="4" y="4" width="212" height="132" rx="8" fill="#1a1a2e" />
            <rect x="8" y="8" width="204" height="124" rx="6" fill="url(#windowBg)" />
            <rect x="8" y="8" width="204" height="124" rx="6" fill="url(#windowHighlight)" />
            
            <!-- 窗户边框 -->
            <rect x="4" y="4" width="212" height="132" rx="8" fill="none" stroke="#3d3d5c" stroke-width="4" />
            
            <!-- 罗马杆 -->
            <rect x="2" y="6" width="216" height="10" rx="5" fill="url(#rodGradient)" />
            <rect x="2" y="6" width="216" height="3" rx="1.5" fill="rgba(255,255,255,0.2)" />
            
            <!-- 挂环 -->
            <g v-for="i in 12" :key="'ring-' + i">
              <circle :cx="10 + (i-1) * 18.3" cy="11" r="3" fill="url(#ringGradient)" />
              <circle :cx="10 + (i-1) * 18.3" cy="11" r="1.5" fill="#d0d0d0" />
            </g>
            
            <!-- 左侧窗帘层叠层（收起时显示） -->
            <g :transform="`translate(${leftFoldOffset}, 0)`">
              <!-- 第1层（最内层） -->
              <g :opacity="leftFoldOpacities[0]" style="transition: all 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94)">
                <path
                  :d="leftCurtainPath"
                  fill="url(#curtainFabric)"
                  :transform="`translate(${-leftFoldOffsets[0]}, 0) scaleX(0.95)`"
                />
                <path
                  :d="leftCurtainPath"
                  fill="url(#foldShade)"
                  :transform="`translate(${-leftFoldOffsets[0]}, 0) scaleX(0.95)`"
                />
              </g>
              
              <!-- 第2层 -->
              <g :opacity="leftFoldOpacities[1]" style="transition: all 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94)">
                <path
                  :d="leftCurtainPath"
                  fill="url(#curtainFabric)"
                  :transform="`translate(${-leftFoldOffsets[1]}, 0) scaleX(0.92)`"
                />
                <path
                  :d="leftCurtainPath"
                  fill="url(#foldShade)"
                  :transform="`translate(${-leftFoldOffsets[1]}, 0) scaleX(0.92)`"
                />
              </g>
              
              <!-- 第3层（最外层） -->
              <g :opacity="leftFoldOpacities[2]" style="transition: all 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94)">
                <path
                  :d="leftCurtainPath"
                  fill="url(#curtainFabric)"
                  :transform="`translate(${-leftFoldOffsets[2]}, 0) scaleX(0.88)`"
                />
                <path
                  :d="leftCurtainPath"
                  fill="url(#foldShade)"
                  :transform="`translate(${-leftFoldOffsets[2]}, 0) scaleX(0.88)`"
                />
              </g>
            </g>
            
            <!-- 右侧窗帘层叠层 -->
            <g :transform="`translate(${rightFoldOffset}, 0)`">
              <!-- 第1层（最内层） -->
              <g :opacity="rightFoldOpacities[0]" style="transition: all 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94)">
                <path
                  :d="rightCurtainPath"
                  fill="url(#curtainFabric)"
                  :transform="`translate(${rightFoldOffsets[0]}, 0) scaleX(0.95)`"
                />
                <path
                  :d="rightCurtainPath"
                  fill="url(#foldShadeRight)"
                  :transform="`translate(${rightFoldOffsets[0]}, 0) scaleX(0.95)`"
                />
              </g>
              
              <!-- 第2层 -->
              <g :opacity="rightFoldOpacities[1]" style="transition: all 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94)">
                <path
                  :d="rightCurtainPath"
                  fill="url(#curtainFabric)"
                  :transform="`translate(${rightFoldOffsets[1]}, 0) scaleX(0.92)`"
                />
                <path
                  :d="rightCurtainPath"
                  fill="url(#foldShadeRight)"
                  :transform="`translate(${rightFoldOffsets[1]}, 0) scaleX(0.92)`"
                />
              </g>
              
              <!-- 第3层（最外层） -->
              <g :opacity="rightFoldOpacities[2]" style="transition: all 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94)">
                <path
                  :d="rightCurtainPath"
                  fill="url(#curtainFabric)"
                  :transform="`translate(${rightFoldOffsets[2]}, 0) scaleX(0.88)`"
                />
                <path
                  :d="rightCurtainPath"
                  fill="url(#foldShadeRight)"
                  :transform="`translate(${rightFoldOffsets[2]}, 0) scaleX(0.88)`"
                />
              </g>
            </g>
            
            <!-- 左侧主窗帘 -->
            <g 
              :transform="`translate(${leftTranslateX}, 0)`"
              style="transition: transform 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94)"
            >
              <path
                :d="leftCurtainPath"
                fill="url(#curtainFabric)"
              />
              <path
                :d="leftCurtainPath"
                fill="url(#curtainHighlight)"
              />
              <path
                :d="leftCurtainPath"
                fill="url(#curtainLeftShade)"
                opacity="0.6"
              />
              
              <!-- 窗帘褶皱线条 -->
              <g v-for="i in 8" :key="'left-fold-' + i" opacity="0.08">
                <path
                  :d="`M ${15 + (i-1) * 12} 16 Q ${15 + (i-1) * 12 + 3} ${60 + waveOffset(i)} ${15 + (i-1) * 12} 110`"
                  stroke="#000000"
                  stroke-width="2"
                  fill="none"
                />
              </g>
            </g>
            
            <!-- 右侧主窗帘 -->
            <g 
              :transform="`translate(${rightTranslateX}, 0)`"
              style="transition: transform 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94)"
            >
              <path
                :d="rightCurtainPath"
                fill="url(#curtainFabric)"
              />
              <path
                :d="rightCurtainPath"
                fill="url(#curtainHighlight)"
              />
              <path
                :d="rightCurtainPath"
                fill="url(#curtainRightShade)"
                opacity="0.6"
              />
              
              <!-- 窗帘褶皱线条 -->
              <g v-for="i in 8" :key="'right-fold-' + i" opacity="0.08">
                <path
                  :d="`M ${110 + (i-1) * 12} 16 Q ${110 + (i-1) * 12 - 3} ${60 + waveOffset(i)} ${110 + (i-1) * 12} 110`"
                  stroke="#000000"
                  stroke-width="2"
                  fill="none"
                />
              </g>
            </g>
            
            <!-- 中间缝隙透光效果（半开时） -->
            <rect
              v-if="gapWidth > 0 && gapWidth < 30"
              :x="gapX"
              y="16"
              :width="gapWidth"
              height="94"
              fill="url(#gapLight)"
              opacity="0.7"
              style="transition: all 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94)"
            />
            
            <!-- 闭合时中间的细微缝隙 -->
            <line
              v-if="gapWidth <= 2 && tempPosition < 100"
              x1="110"
              y1="16"
              x2="110"
              y2="110"
              stroke="rgba(135, 206, 235, 0.3)"
              stroke-width="2"
            />
          </svg>
        </div>

        <!-- 滑块控制 -->
        <input
          type="range"
          min="0"
          max="100"
          :value="tempPosition"
          @input="handleCurtainInput($event)"
          @change="handleCurtainChange"
          class="slider curtain-slider"
          :style="curtainSliderStyle"
          :disabled="!isDeviceOnline"
        />
        
        <!-- 快捷按钮 -->
        <div class="curtain-quick-buttons">
          <button
            class="quick-btn"
            @click="handleQuickPosition(0)"
            :disabled="!isDeviceOnline"
            :class="{ 'btn-disabled': !isDeviceOnline }"
          >
            全关
          </button>
          <button
            class="quick-btn"
            @click="handleQuickPosition(50)"
            :disabled="!isDeviceOnline"
            :class="{ 'btn-disabled': !isDeviceOnline }"
          >
            半开
          </button>
          <button
            class="quick-btn"
            @click="handleQuickPosition(100)"
            :disabled="!isDeviceOnline"
            :class="{ 'btn-disabled': !isDeviceOnline }"
          >
            全开
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue';

const props = defineProps({
  device: {
    type: Object,
    required: true
  }
});

const emit = defineEmits(['control', 'simulate-toggle']);

// 空调模式配置
const acModes = [
  { value: 'cool', label: '制冷', icon: '❄️' },
  { value: 'heat', label: '制热', icon: '🔥' },
  { value: 'fan', label: '送风', icon: '💨' },
  { value: 'dry', label: '除湿', icon: '💧' }
];

// 本地临时状态（用于滑块拖动时的实时显示）
const tempBrightness = ref(props.device.brightness);
const tempPosition = ref(props.device.position);

// 监听 props 变化，同步本地状态
watch(() => props.device.brightness, (newVal) => {
  console.log('watch: brightness 变化:', newVal);
  tempBrightness.value = newVal;
}, { immediate: true });

watch(() => props.device.position, (newVal) => {
  console.log('watch: position 变化:', newVal);
  tempPosition.value = newVal;
}, { immediate: true });

// 计算属性：设备图标
const deviceIcon = computed(() => {
  const icons = {
    light: '💡',
    ac: '❄️',
    curtain: '📜'
  };
  return icons[props.device.type] || '📱';
});

// 计算属性：设备是否在线
const isDeviceOnline = computed(() => {
  return props.device.online !== false;
});

// 方法：处理模拟离线/恢复切换
const handleSimulateToggle = () => {
  emit('simulate-toggle', props.device.id, !isDeviceOnline.value);
};

// 计算属性：设备类型标签
const deviceTypeLabel = computed(() => {
  const labels = {
    light: '灯光',
    ac: '空调',
    curtain: '窗帘'
  };
  return labels[props.device.type] || '设备';
});

// 计算属性：窗帘状态标签
// 逻辑：0% = 全关，50% = 半开，100% = 全开
const curtainStatusLabel = computed(() => {
  const pos = props.device.position;
  if (pos === 0) return '全关';
  if (pos === 100) return '全开';
  if (pos === 50) return '半开';
  return `${pos}%`;
});

// 计算属性：灯泡样式
const lightBulbStyle = computed(() => {
  const brightness = props.device.brightness;
  const isOn = props.device.status;
  
  const opacity = isOn ? 0.3 + (brightness / 100) * 0.7 : 0.1;
  const glowSize = isOn ? 10 + (brightness / 100) * 30 : 5;
  const color = isOn ? '#ffd700' : '#555';
  
  return {
    backgroundColor: color,
    boxShadow: `0 0 ${glowSize}px ${color}`,
    opacity: opacity
  };
});

// 计算属性：滑块样式（使用本地临时状态实现实时拖动显示）
const sliderStyle = computed(() => {
  const percentage = tempBrightness.value;
  return {
    background: `linear-gradient(to right, #667eea 0%, #667eea ${percentage}%, #3a3a5a ${percentage}%, #3a3a5a 100%)`
  };
});

// 计算属性：窗帘滑块样式
const curtainSliderStyle = computed(() => {
  const percentage = tempPosition.value;
  return {
    background: `linear-gradient(to right, #667eea 0%, #667eea ${percentage}%, #3a3a5a ${percentage}%, #3a3a5a 100%)`
  };
});

// 计算属性：窗帘左样式
// 逻辑：position: 0 = 全开（窗帘向两边展开），position: 100 = 全关（窗帘在中间）
const curtainLeftStyle = computed(() => {
  const position = tempPosition.value;
  // 反转逻辑：position=0 时展开 50%，position=100 时展开 0%
  const transform = (100 - position) * 0.5;
  return {
    transform: `translateX(-${transform}%)`
  };
});

// 计算属性：窗帘右样式
const curtainRightStyle = computed(() => {
  const position = tempPosition.value;
  const transform = (100 - position) * 0.5;
  return {
    transform: `translateX(${transform}%)`
  };
});

// 波浪偏移辅助函数（用于褶皱线条）
const waveOffset = (index) => {
  return Math.sin(index * 0.8) * 5;
};

// 左侧窗帘路径 - 波浪形下摆
const leftCurtainPath = computed(() => {
  const topY = 16;
  const bottomY = 110;
  const leftX = 8;
  const rightX = 110;
  
  const waveAmplitude = 6;
  const waveFrequency = 0.15;
  
  const points = [];
  points.push(`M ${leftX} ${topY}`);
  points.push(`L ${leftX} ${bottomY - 10}`);
  
  for (let x = leftX; x <= rightX; x += 4) {
    const progress = (x - leftX) / (rightX - leftX);
    const wave = Math.sin(x * waveFrequency + Math.PI * 0.3) * waveAmplitude;
    const waveY = bottomY + wave;
    points.push(`Q ${x + 2} ${waveY} ${x + 4} ${bottomY}`);
  }
  
  points.push(`L ${rightX} ${topY}`);
  points.push(`Z`);
  
  return points.join(' ');
});

// 右侧窗帘路径 - 波浪形下摆
const rightCurtainPath = computed(() => {
  const topY = 16;
  const bottomY = 110;
  const leftX = 110;
  const rightX = 212;
  
  const waveAmplitude = 6;
  const waveFrequency = 0.15;
  
  const points = [];
  points.push(`M ${leftX} ${topY}`);
  points.push(`L ${leftX} ${bottomY - 10}`);
  
  for (let x = leftX; x <= rightX; x += 4) {
    const wave = Math.sin(x * waveFrequency) * waveAmplitude;
    const waveY = bottomY + wave;
    points.push(`Q ${x + 2} ${waveY} ${x + 4} ${bottomY}`);
  }
  
  points.push(`L ${rightX} ${topY}`);
  points.push(`Z`);
  
  return points.join(' ');
});

// 左侧窗帘位移
// 逻辑：position 0 = 全关（不移，在原位闭合）, position 100 = 全开（向左移出100像素）
const leftTranslateX = computed(() => {
  const position = tempPosition.value;
  const maxMove = -100;
  return (position / 100) * maxMove;
});

// 右侧窗帘位移
// 逻辑：position 0 = 全关（不移，在原位闭合）, position 100 = 全开（向右移出100像素）
const rightTranslateX = computed(() => {
  const position = tempPosition.value;
  const maxMove = 100;
  return (position / 100) * maxMove;
});

// 左侧层叠层的透明度
// 逻辑：position 越大（越打开），层叠层越明显
const leftFoldOpacities = computed(() => {
  const position = tempPosition.value;
  const openRatio = position / 100;  // position 越大，越打开
  
  if (openRatio < 0.5) {
    return [0, 0, 0];
  }
  
  const fadeStart = 0.5;
  const fadeEnd = 0.95;
  
  const calculateOpacity = (layerRatio) => {
    const adjustedRatio = (openRatio - fadeStart) / (fadeEnd - fadeStart) - layerRatio * 0.1;
    return Math.max(0, Math.min(1, adjustedRatio * 1.5));
  };
  
  return [
    calculateOpacity(0),
    calculateOpacity(0.3),
    calculateOpacity(0.6)
  ];
});

// 右侧层叠层的透明度
// 逻辑：与左侧相同，position 越大（越打开），层叠层越明显
const rightFoldOpacities = computed(() => {
  const position = tempPosition.value;
  const openRatio = position / 100;  // 与左侧相同
  
  if (openRatio < 0.5) {
    return [0, 0, 0];
  }
  
  const fadeStart = 0.5;
  const fadeEnd = 0.95;
  
  const calculateOpacity = (layerRatio) => {
    const adjustedRatio = (openRatio - fadeStart) / (fadeEnd - fadeStart) - layerRatio * 0.1;
    return Math.max(0, Math.min(1, adjustedRatio * 1.5));
  };
  
  return [
    calculateOpacity(0),
    calculateOpacity(0.3),
    calculateOpacity(0.6)
  ];
});

// 左侧层叠层的位置偏移
const leftFoldOffsets = computed(() => [8, 16, 24]);
const rightFoldOffsets = computed(() => [-8, -16, -24]);

// 左侧层叠层整体位移
const leftFoldOffset = computed(() => {
  return leftTranslateX.value;
});

// 右侧层叠层整体位移
const rightFoldOffset = computed(() => {
  return rightTranslateX.value;
});

// 缝隙宽度
// 逻辑：只在半开状态显示缝隙，全关和全开时不显示
const gapWidth = computed(() => {
  const position = tempPosition.value;
  
  // 左窗帘右边缘 = 初始右边界 110 + 位移
  const leftEdge = 110 + leftTranslateX.value;
  // 右窗帘左边缘 = 初始左边界 110 + 位移
  const rightEdge = 110 + rightTranslateX.value;
  const gap = rightEdge - leftEdge;
  
  // 全关（position 0-5）和全开（position 95-100）时不显示缝隙
  if (position <= 5 || position >= 95) {
    return 0;
  }
  
  return Math.max(0, gap);
});

// 缝隙X位置
const gapX = computed(() => {
  // 左窗帘右边缘
  return 110 + leftTranslateX.value;
});

// 方法：切换开关状态
const handleToggleStatus = () => {
  if (!isDeviceOnline.value) return;
  const newStatus = !props.device.status;
  console.log('切换开关状态:', props.device.id, newStatus);
  emit('control', props.device.id, { status: newStatus });
};

// 方法：处理亮度输入（实时更新本地临时状态）
const handleBrightnessInput = (event) => {
  if (!isDeviceOnline.value) return;
  tempBrightness.value = parseInt(event.target.value);
};

// 方法：处理亮度变化（发送到后端）
const handleBrightnessChange = () => {
  if (!isDeviceOnline.value) return;
  console.log('亮度变化:', props.device.id, tempBrightness.value);
  emit('control', props.device.id, { brightness: tempBrightness.value });
};

// 方法：调整温度
const handleTempAdjust = (delta) => {
  if (!isDeviceOnline.value) return;
  const newTemp = Math.max(16, Math.min(30, props.device.temperature + delta));
  console.log('温度调整:', props.device.id, newTemp);
  emit('control', props.device.id, { temperature: newTemp });
};

// 方法：切换空调模式
const handleModeChange = (mode) => {
  if (!isDeviceOnline.value || !props.device.status) return;
  console.log('模式切换:', props.device.id, mode);
  emit('control', props.device.id, { mode });
};

// 方法：处理窗帘输入（实时更新本地临时状态）
const handleCurtainInput = (event) => {
  if (!isDeviceOnline.value) return;
  tempPosition.value = parseInt(event.target.value);
};

// 方法：处理窗帘变化（发送到后端）
const handleCurtainChange = () => {
  if (!isDeviceOnline.value) return;
  console.log('窗帘变化:', props.device.id, tempPosition.value);
  emit('control', props.device.id, { position: tempPosition.value });
};

// 方法：快捷设置窗帘位置
const handleQuickPosition = (position) => {
  if (!isDeviceOnline.value) return;
  tempPosition.value = position;
  console.log('快捷设置窗帘:', props.device.id, position);
  emit('control', props.device.id, { position });
};
</script>

<style scoped>
.device-card {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 16px;
  padding: 24px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  transition: all 0.3s ease;
}

.device-card:hover {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(102, 126, 234, 0.3);
  transform: translateY(-2px);
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.2);
}

/* 灯光关闭时卡片变暗 */
.device-card.card-disabled {
  background: rgba(0, 0, 0, 0.3);
  border-color: rgba(255, 255, 255, 0.05);
  opacity: 0.7;
}

.device-card.card-disabled:hover {
  transform: none;
  box-shadow: none;
  border-color: rgba(255, 255, 255, 0.05);
}

/* 设备离线时卡片变暗 */
.device-card.device-offline {
  background: rgba(50, 30, 30, 0.5);
  border-color: rgba(239, 68, 68, 0.3);
  opacity: 0.85;
}

.device-card.device-offline:hover {
  transform: none;
  box-shadow: none;
  border-color: rgba(239, 68, 68, 0.4);
}

/* 设备状态行 */
.device-status-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* 离线标签 */
.offline-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  background: rgba(239, 68, 68, 0.2);
  border: 1px solid rgba(239, 68, 68, 0.4);
  border-radius: 12px;
  font-size: 11px;
  color: #ef4444;
  font-weight: 500;
  animation: badgePulse 1.5s ease-in-out infinite;
}

@keyframes badgePulse {
  0%, 100% {
    opacity: 1;
    box-shadow: 0 0 4px rgba(239, 68, 68, 0.3);
  }
  50% {
    opacity: 0.7;
    box-shadow: 0 0 8px rgba(239, 68, 68, 0.5);
  }
}

/* 离线图标样式 */
.icon-offline {
  filter: grayscale(50%) brightness(0.7);
}

/* 控制区域禁用样式 */
.control-disabled {
  filter: grayscale(60%) brightness(0.8);
  pointer-events: none;
}

/* 开关禁用样式 */
.switch-disabled {
  opacity: 0.5;
  cursor: not-allowed !important;
}

/* 按钮禁用样式 */
.btn-disabled {
  opacity: 0.5;
  cursor: not-allowed !important;
}

/* 头部右侧操作区域 */
.header-right-actions {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

/* 模拟离线按钮 */
.simulate-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  background: rgba(59, 130, 246, 0.15);
  border: 1px solid rgba(59, 130, 246, 0.3);
  border-radius: 8px;
  font-size: 12px;
  color: #60a5fa;
  cursor: pointer;
  transition: all 0.2s ease;
  white-space: nowrap;
}

.simulate-btn:hover {
  background: rgba(59, 130, 246, 0.25);
  border-color: rgba(59, 130, 246, 0.5);
}

.simulate-btn.simulate-offline {
  background: rgba(34, 197, 94, 0.15);
  border-color: rgba(34, 197, 94, 0.3);
  color: #4ade80;
}

.simulate-btn.simulate-offline:hover {
  background: rgba(34, 197, 94, 0.25);
  border-color: rgba(34, 197, 94, 0.5);
}

/* 卡片头部 */
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 20px;
}

.device-info {
  display: flex;
  align-items: center;
  gap: 12px;
}

.device-icon {
  font-size: 32px;
}

.device-name-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.device-name {
  color: #e0e0ff;
  font-size: 18px;
  font-weight: 600;
}

.device-type-label {
  color: #8080a0;
  font-size: 12px;
}

/* 开关按钮 */
.switch-container {
  display: flex;
  align-items: center;
}

.switch {
  width: 52px;
  height: 28px;
  background: #3a3a5a;
  border-radius: 14px;
  position: relative;
  cursor: pointer;
  transition: background-color 0.3s ease;
}

.switch.active {
  background: linear-gradient(90deg, #667eea 0%, #764ba2 100%);
}

.switch-slider {
  width: 22px;
  height: 22px;
  background: white;
  border-radius: 50%;
  position: absolute;
  top: 3px;
  left: 3px;
  transition: transform 0.3s ease;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
}

.switch.active .switch-slider {
  transform: translateX(24px);
}

/* 控制区域 */
.control-area {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.control-label {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.control-label span:first-child {
  color: #c0c0e0;
  font-size: 14px;
  font-weight: 500;
}

.control-label .value {
  color: #667eea;
  font-size: 14px;
  font-weight: 600;
}

/* 滑块样式 */
.slider {
  width: 100%;
  height: 8px;
  border-radius: 4px;
  outline: none;
  -webkit-appearance: none;
  appearance: none;
  cursor: pointer;
}

.slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 20px;
  height: 20px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 50%;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(102, 126, 234, 0.5);
  transition: transform 0.2s ease;
}

.slider::-webkit-slider-thumb:hover {
  transform: scale(1.1);
}

.slider::-moz-range-thumb {
  width: 20px;
  height: 20px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 50%;
  cursor: pointer;
  border: none;
  box-shadow: 0 2px 8px rgba(102, 126, 234, 0.5);
}

/* 灯光控制 */
.brightness-control {
  display: flex;
  flex-direction: column;
}

.brightness-preview {
  display: flex;
  justify-content: center;
  margin-top: 16px;
}

.light-bulb {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  transition: all 0.5s ease;
}

/* 空调控制 */
.temperature-control {
  display: flex;
  flex-direction: column;
}

.temperature-adjust {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 20px;
}

.temp-btn {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: 2px solid rgba(102, 126, 234, 0.3);
  background: rgba(102, 126, 234, 0.1);
  color: #667eea;
  font-size: 24px;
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
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 16px 32px;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.1);
}

.temp-value {
  color: #e0e0ff;
  font-size: 36px;
  font-weight: 700;
}

.temp-unit {
  color: #8080a0;
  font-size: 14px;
}

/* 空调模式按钮 */
.mode-control {
  display: flex;
  flex-direction: column;
}

.mode-buttons {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.mode-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 12px 8px;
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
  font-size: 20px;
}

.mode-name {
  color: #a0a0c0;
  font-size: 11px;
}

.mode-btn.active .mode-name {
  color: #667eea;
}

/* 窗帘控制 */
.curtain-control {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.curtain-visual {
  display: flex;
  justify-content: center;
  margin: 8px 0;
}

.window-frame {
  width: 220px;
  height: 140px;
  background: #1a1a2e;
  border-radius: 12px;
  position: relative;
  overflow: hidden;
  border: 4px solid #3d3d5c;
  box-shadow: inset 0 4px 20px rgba(0, 0, 0, 0.5);
}

.window-glass {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: linear-gradient(180deg, 
    #87ceeb 0%, 
    #6bb3ff 30%, 
    #4a9eff 60%, 
    #2d7dd2 100%);
  opacity: 0.8;
}

/* 窗户高光效果 */
.window-glass::after {
  content: '';
  position: absolute;
  top: 10%;
  left: 10%;
  right: 10%;
  height: 40%;
  background: linear-gradient(180deg, 
    rgba(255, 255, 255, 0.4) 0%, 
    rgba(255, 255, 255, 0.1) 50%, 
    transparent 100%);
  border-radius: 50%;
}

.curtain-left,
.curtain-right {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 52%;
  transition: transform 0.5s cubic-bezier(0.4, 0, 0.2, 1);
  z-index: 1;
}

/* 窗帘主体 - 米白色，带有褶皱效果 */
.curtain-left {
  left: 0;
  background: 
    repeating-linear-gradient(
      90deg,
      #f5f5dc 0px,
      #f0e68c 3px,
      #f5f5dc 6px,
      #fffacd 10px,
      #f5f5dc 15px
    ),
    linear-gradient(90deg, 
      rgba(255,255,255,0.3) 0%, 
      rgba(255,255,255,0.1) 30%, 
      rgba(0,0,0,0.05) 70%, 
      rgba(0,0,0,0.1) 100%);
  box-shadow: 
    inset -15px 0 30px rgba(0, 0, 0, 0.15),
    inset 0 0 20px rgba(255, 255, 255, 0.2);
}

.curtain-right {
  right: 0;
  background: 
    repeating-linear-gradient(
      90deg,
      #f5f5dc 0px,
      #fffacd 3px,
      #f5f5dc 6px,
      #f0e68c 10px,
      #f5f5dc 15px
    ),
    linear-gradient(90deg, 
      rgba(0,0,0,0.1) 0%, 
      rgba(0,0,0,0.05) 30%, 
      rgba(255,255,255,0.1) 70%, 
      rgba(255,255,255,0.3) 100%);
  box-shadow: 
    inset 15px 0 30px rgba(0, 0, 0, 0.15),
    inset 0 0 20px rgba(255, 255, 255, 0.2);
}

/* 窗帘顶部装饰 - 罗马杆 */
.curtain-left::after,
.curtain-right::after {
  content: '';
  position: absolute;
  top: -4px;
  left: 0;
  right: 0;
  height: 12px;
  background: linear-gradient(180deg, #8b7355 0%, #6b5344 50%, #5a4636 100%);
  border-radius: 6px;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4);
}

/* 窗帘褶皱阴影效果 */
.curtain-left::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  right: 0;
  width: 20px;
  background: linear-gradient(90deg, 
    transparent 0%, 
    rgba(0, 0, 0, 0.1) 50%, 
    rgba(0, 0, 0, 0.2) 100%);
}

.curtain-right::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 20px;
  background: linear-gradient(270deg, 
    transparent 0%, 
    rgba(0, 0, 0, 0.1) 50%, 
    rgba(0, 0, 0, 0.2) 100%);
}

/* 窗帘挂环 */
.curtain-left .curtain-rings,
.curtain-right .curtain-rings {
  position: absolute;
  top: 2px;
  left: 0;
  right: 0;
  height: 8px;
  display: flex;
  justify-content: space-around;
  align-items: center;
}

.curtain-ring {
  width: 8px;
  height: 8px;
  background: linear-gradient(180deg, #d4d4d4 0%, #a0a0a0 100%);
  border-radius: 50%;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
}

/* 窗帘快捷按钮 */
.curtain-quick-buttons {
  display: flex;
  gap: 12px;
  justify-content: center;
  margin-top: 8px;
}

.quick-btn {
  padding: 8px 20px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 6px;
  color: #a0a0c0;
  font-size: 13px;
  cursor: pointer;
  transition: all 0.3s ease;
}

.quick-btn:hover {
  background: rgba(102, 126, 234, 0.1);
  border-color: rgba(102, 126, 234, 0.3);
  color: #667eea;
}
</style>
