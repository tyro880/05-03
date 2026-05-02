<template>
  <div 
    class="device-card" 
    :class="[
      `device-${device.type}`,
      { 'card-disabled': device.type === 'light' && !device.status }
    ]"
  >
    <!-- 卡片头部 -->
    <div class="card-header">
      <div class="device-info">
        <span class="device-icon">{{ deviceIcon }}</span>
        <div class="device-name-group">
          <span class="device-name">{{ device.name }}</span>
          <span class="device-type-label">{{ deviceTypeLabel }}</span>
        </div>
      </div>
      
      <!-- 开关按钮（灯光和空调有开关） -->
      <div v-if="device.type === 'light' || device.type === 'ac'" class="switch-container">
        <div
          class="switch"
          :class="{ active: device.status }"
          @click="handleToggleStatus"
        >
          <div class="switch-slider"></div>
        </div>
      </div>
    </div>

    <!-- 灯光控制区域 -->
    <div v-if="device.type === 'light'" class="control-area">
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
    <div v-if="device.type === 'ac'" class="control-area">
      <!-- 温度控制 -->
      <div class="temperature-control">
        <div class="control-label">
          <span>🌡️ 温度设定</span>
          <span class="value">{{ device.temperature }}°C</span>
        </div>
        <div class="temperature-adjust">
          <button class="temp-btn" @click="handleTempAdjust(-1)" :disabled="!device.status">
            <span>−</span>
          </button>
          <div class="temp-display">
            <span class="temp-value">{{ device.temperature }}</span>
            <span class="temp-unit">°C</span>
          </div>
          <button class="temp-btn" @click="handleTempAdjust(1)" :disabled="!device.status">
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
              { disabled: !device.status }
            ]"
            @click="handleModeChange(mode.value)"
            :disabled="!device.status"
          >
            <span class="mode-icon">{{ mode.icon }}</span>
            <span class="mode-name">{{ mode.label }}</span>
          </button>
        </div>
      </div>
    </div>

    <!-- 窗帘控制区域 -->
    <div v-if="device.type === 'curtain'" class="control-area">
      <div class="curtain-control">
        <div class="control-label">
          <span>🪟 开合程度</span>
          <span class="value">{{ curtainStatusLabel }}</span>
        </div>
        
        <!-- 窗帘可视化 -->
        <div class="curtain-visual">
          <div class="window-frame">
            <div
              class="curtain-left"
              :style="curtainLeftStyle"
            ></div>
            <div
              class="curtain-right"
              :style="curtainRightStyle"
            ></div>
            <div class="window-glass"></div>
          </div>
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
        />
        
        <!-- 快捷按钮 -->
        <div class="curtain-quick-buttons">
          <button
            class="quick-btn"
            @click="handleQuickPosition(0)"
          >
            全开
          </button>
          <button
            class="quick-btn"
            @click="handleQuickPosition(50)"
          >
            半开
          </button>
          <button
            class="quick-btn"
            @click="handleQuickPosition(100)"
          >
            全关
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

const emit = defineEmits(['control']);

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
    curtain: '🪟'
  };
  return icons[props.device.type] || '📱';
});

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
const curtainStatusLabel = computed(() => {
  const pos = props.device.position;
  if (pos === 0) return '全开';
  if (pos === 100) return '全关';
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
const curtainLeftStyle = computed(() => {
  const position = props.device.position;
  const transform = position * 0.5;
  return {
    transform: `translateX(-${transform}%)`
  };
});

// 计算属性：窗帘右样式
const curtainRightStyle = computed(() => {
  const position = props.device.position;
  const transform = position * 0.5;
  return {
    transform: `translateX(${transform}%)`
  };
});

// 方法：切换开关状态
const handleToggleStatus = () => {
  const newStatus = !props.device.status;
  console.log('切换开关状态:', props.device.id, newStatus);
  emit('control', props.device.id, { status: newStatus });
};

// 方法：处理亮度输入（实时更新本地临时状态）
const handleBrightnessInput = (event) => {
  tempBrightness.value = parseInt(event.target.value);
};

// 方法：处理亮度变化（发送到后端）
const handleBrightnessChange = () => {
  console.log('亮度变化:', props.device.id, tempBrightness.value);
  emit('control', props.device.id, { brightness: tempBrightness.value });
};

// 方法：调整温度
const handleTempAdjust = (delta) => {
  const newTemp = Math.max(16, Math.min(30, props.device.temperature + delta));
  console.log('温度调整:', props.device.id, newTemp);
  emit('control', props.device.id, { temperature: newTemp });
};

// 方法：切换空调模式
const handleModeChange = (mode) => {
  if (!props.device.status) return;
  console.log('模式切换:', props.device.id, mode);
  emit('control', props.device.id, { mode });
};

// 方法：处理窗帘输入（实时更新本地临时状态）
const handleCurtainInput = (event) => {
  tempPosition.value = parseInt(event.target.value);
};

// 方法：处理窗帘变化（发送到后端）
const handleCurtainChange = () => {
  console.log('窗帘变化:', props.device.id, tempPosition.value);
  emit('control', props.device.id, { position: tempPosition.value });
};

// 方法：快捷设置窗帘位置
const handleQuickPosition = (position) => {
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
  width: 200px;
  height: 120px;
  background: #2a2a4a;
  border-radius: 8px;
  position: relative;
  overflow: hidden;
  border: 3px solid #4a4a6a;
}

.window-glass {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: linear-gradient(180deg, #87ceeb 0%, #1e90ff 100%);
  opacity: 0.6;
}

.curtain-left,
.curtain-right {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 50%;
  background: linear-gradient(90deg, #8b4513 0%, #a0522d 50%, #8b4513 100%);
  transition: transform 0.5s ease;
  box-shadow: inset 0 0 20px rgba(0, 0, 0, 0.3);
  z-index: 1;
}

.curtain-left {
  left: 0;
  transform-origin: left;
}

.curtain-right {
  right: 0;
  transform-origin: right;
}

.curtain-left::before,
.curtain-right::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  width: 10px;
  background: linear-gradient(90deg, transparent, rgba(255,255,255,0.1), transparent);
}

.curtain-left::before {
  right: 0;
}

.curtain-right::before {
  left: 0;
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
