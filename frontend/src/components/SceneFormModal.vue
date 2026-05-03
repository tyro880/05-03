<template>
  <div v-if="visible" class="modal-overlay" @click.self="handleClose">
    <div class="modal-container">
      <div class="modal-header">
        <h3>{{ editingScene ? '编辑场景' : '新建场景' }}</h3>
        <button class="close-btn" @click="handleClose">×</button>
      </div>

      <div class="modal-body">
        <div class="form-group">
          <label class="form-label">场景名称</label>
          <input 
            type="text" 
            v-model="formData.name" 
            class="form-input"
            placeholder="请输入场景名称"
          />
        </div>

        <div class="form-group">
          <label class="form-label">选择房间</label>
          <select v-model="formData.roomId" class="form-select" @change="handleRoomChange">
            <option value="" disabled>请选择房间</option>
            <option v-for="room in rooms" :key="room.id" :value="room.id">
              {{ room.name }}
            </option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">选择设备及目标状态</label>
          <div class="device-list">
            <div 
              v-for="device in currentRoomDevices" 
              :key="device.id" 
              class="device-item"
              :class="{ selected: isDeviceSelected(device.id) }"
              @click="toggleDevice(device)"
            >
              <div class="device-item-header">
                <div class="device-checkbox">
                  <span v-if="isDeviceSelected(device.id)">✓</span>
                </div>
                <span class="device-item-icon">{{ getDeviceIcon(device.type) }}</span>
                <span class="device-item-name">{{ device.name }}</span>
              </div>

              <div v-if="isDeviceSelected(device.id)" class="device-controls">
                <div v-if="device.type === 'light'" class="control-row">
                  <label class="control-sub-label">开关状态</label>
                  <div class="switch-small" :class="{ active: getDeviceState(device.id)?.status }" @click.stop="toggleDeviceStatus(device.id)">
                    <div class="switch-small-slider"></div>
                  </div>
                </div>
                <div v-if="device.type === 'light'" class="control-row">
                  <label class="control-sub-label">亮度: {{ getDeviceState(device.id)?.brightness ?? 50 }}%</label>
                  <input 
                    type="range" 
                    min="0" 
                    max="100" 
                    :value="getDeviceState(device.id)?.brightness ?? 50"
                    @input="updateDeviceState(device.id, 'brightness', parseInt($event.target.value))"
                    @click.stop
                    class="slider-small"
                  />
                </div>

                <div v-if="device.type === 'ac'" class="control-row">
                  <label class="control-sub-label">开关状态</label>
                  <div class="switch-small" :class="{ active: getDeviceState(device.id)?.status ?? true }" @click.stop="toggleDeviceStatus(device.id)">
                    <div class="switch-small-slider"></div>
                  </div>
                </div>
                <div v-if="device.type === 'ac'" class="control-row">
                  <label class="control-sub-label">温度: {{ getDeviceState(device.id)?.temperature ?? 26 }}°C</label>
                  <div class="temp-controls-small">
                    <button class="temp-btn-small" @click.stop="adjustTemp(device.id, -1)">−</button>
                    <span class="temp-display-small">{{ getDeviceState(device.id)?.temperature ?? 26 }}°C</span>
                    <button class="temp-btn-small" @click.stop="adjustTemp(device.id, 1)">+</button>
                  </div>
                </div>
                <div v-if="device.type === 'ac'" class="control-row">
                  <label class="control-sub-label">模式</label>
                  <div class="mode-buttons-small">
                    <button 
                      v-for="mode in acModes" 
                      :key="mode.value"
                      class="mode-btn-small"
                      :class="{ active: getDeviceState(device.id)?.mode === mode.value }"
                      @click.stop="updateDeviceState(device.id, 'mode', mode.value)"
                    >
                      {{ mode.label }}
                    </button>
                  </div>
                </div>

                <div v-if="device.type === 'curtain'" class="control-row">
                  <label class="control-sub-label">开合程度: {{ getDeviceState(device.id)?.position ?? 50 }}%</label>
                  <input 
                    type="range" 
                    min="0" 
                    max="100" 
                    :value="getDeviceState(device.id)?.position ?? 50"
                    @input="updateDeviceState(device.id, 'position', parseInt($event.target.value))"
                    @click.stop
                    class="slider-small"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="modal-footer">
        <button class="btn-cancel" @click="handleClose">取消</button>
        <button class="btn-confirm" @click="handleSubmit" :disabled="!canSubmit">
          {{ editingScene ? '保存' : '创建' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue';

const props = defineProps({
  visible: {
    type: Boolean,
    default: false
  },
  rooms: {
    type: Array,
    default: () => []
  },
  editingScene: {
    type: Object,
    default: null
  }
});

const emit = defineEmits(['close', 'submit']);

const acModes = [
  { value: 'cool', label: '制冷' },
  { value: 'heat', label: '制热' },
  { value: 'fan', label: '送风' },
  { value: 'dry', label: '除湿' }
];

const formData = ref({
  name: '',
  roomId: '',
  selectedDevices: []
});

const currentRoomDevices = computed(() => {
  const room = props.rooms.find(r => r.id === formData.value.roomId);
  return room ? room.devices : [];
});

const canSubmit = computed(() => {
  return formData.value.name && 
         formData.value.roomId && 
         formData.value.selectedDevices.length > 0;
});

watch(() => props.visible, (newVal) => {
  if (newVal) {
    if (props.editingScene) {
      formData.value = {
        name: props.editingScene.name,
        roomId: props.editingScene.roomId,
        selectedDevices: props.editingScene.actions.map(action => ({
          deviceId: action.deviceId,
          deviceType: action.deviceType,
          status: action.status,
          brightness: action.brightness,
          temperature: action.temperature,
          mode: action.mode,
          position: action.position
        }))
      };
    } else {
      formData.value = {
        name: '',
        roomId: '',
        selectedDevices: []
      };
    }
  }
});

watch(() => props.editingScene, (newVal) => {
  if (newVal && props.visible) {
    formData.value = {
      name: newVal.name,
      roomId: newVal.roomId,
      selectedDevices: newVal.actions.map(action => ({
        deviceId: action.deviceId,
        deviceType: action.deviceType,
        status: action.status,
        brightness: action.brightness,
        temperature: action.temperature,
        mode: action.mode,
        position: action.position
      }))
    };
  }
});

const getDeviceIcon = (type) => {
  const icons = {
    light: '💡',
    ac: '❄️',
    curtain: '📜'
  };
  return icons[type] || '📱';
};

const isDeviceSelected = (deviceId) => {
  return formData.value.selectedDevices.some(d => d.deviceId === deviceId);
};

const getDeviceState = (deviceId) => {
  return formData.value.selectedDevices.find(d => d.deviceId === deviceId);
};

const toggleDevice = (device) => {
  const index = formData.value.selectedDevices.findIndex(d => d.deviceId === device.id);
  if (index !== -1) {
    formData.value.selectedDevices.splice(index, 1);
  } else {
    const newSelection = {
      deviceId: device.id,
      deviceType: device.type
    };
    
    if (device.type === 'light') {
      newSelection.status = true;
      newSelection.brightness = device.brightness || 50;
    } else if (device.type === 'ac') {
      newSelection.status = true;
      newSelection.temperature = device.temperature || 26;
      newSelection.mode = device.mode || 'cool';
    } else if (device.type === 'curtain') {
      newSelection.position = device.position || 50;
    }
    
    formData.value.selectedDevices.push(newSelection);
  }
};

const toggleDeviceStatus = (deviceId) => {
  const deviceState = getDeviceState(deviceId);
  if (deviceState) {
    deviceState.status = !deviceState.status;
  }
};

const updateDeviceState = (deviceId, key, value) => {
  const deviceState = getDeviceState(deviceId);
  if (deviceState) {
    deviceState[key] = value;
  }
};

const adjustTemp = (deviceId, delta) => {
  const deviceState = getDeviceState(deviceId);
  if (deviceState) {
    const newTemp = Math.max(16, Math.min(30, (deviceState.temperature || 26) + delta));
    deviceState.temperature = newTemp;
  }
};

const handleRoomChange = () => {
  formData.value.selectedDevices = [];
};

const handleClose = () => {
  emit('close');
};

const handleSubmit = () => {
  if (!canSubmit.value) return;

  const submitData = {
    name: formData.value.name,
    roomId: formData.value.roomId,
    actions: formData.value.selectedDevices.map(d => ({
      deviceId: d.deviceId,
      deviceType: d.deviceType,
      status: d.status,
      brightness: d.brightness,
      temperature: d.temperature,
      mode: d.mode,
      position: d.position
    }))
  };

  emit('submit', submitData);
};
</script>

<style scoped>
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.7);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
}

.modal-container {
  background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%);
  border-radius: 16px;
  width: 90%;
  max-width: 520px;
  max-height: 85vh;
  display: flex;
  flex-direction: column;
  border: 1px solid rgba(102, 126, 234, 0.3);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px 24px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.1);
}

.modal-header h3 {
  color: #e0e0ff;
  font-size: 20px;
  font-weight: 600;
  margin: 0;
}

.close-btn {
  background: none;
  border: none;
  color: #8080a0;
  font-size: 28px;
  cursor: pointer;
  line-height: 1;
  padding: 0;
  transition: color 0.2s;
}

.close-btn:hover {
  color: #e0e0ff;
}

.modal-body {
  padding: 20px 24px;
  overflow-y: auto;
  flex: 1;
}

.form-group {
  margin-bottom: 20px;
}

.form-label {
  display: block;
  color: #c0c0e0;
  font-size: 14px;
  font-weight: 500;
  margin-bottom: 8px;
}

.form-input,
.form-select {
  width: 100%;
  padding: 12px 16px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 8px;
  color: #e0e0ff;
  font-size: 14px;
  outline: none;
  transition: border-color 0.2s, background 0.2s;
  box-sizing: border-box;
}

.form-input:focus,
.form-select:focus {
  border-color: #667eea;
  background: rgba(102, 126, 234, 0.1);
}

.form-select {
  cursor: pointer;
}

.form-select option {
  background: #1a1a2e;
  color: #e0e0ff;
}

.device-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.device-item {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  padding: 16px;
  cursor: pointer;
  transition: all 0.2s;
}

.device-item:hover {
  background: rgba(102, 126, 234, 0.08);
  border-color: rgba(102, 126, 234, 0.3);
}

.device-item.selected {
  background: rgba(102, 126, 234, 0.12);
  border-color: #667eea;
}

.device-item-header {
  display: flex;
  align-items: center;
  gap: 12px;
}

.device-checkbox {
  width: 20px;
  height: 20px;
  border: 2px solid rgba(255, 255, 255, 0.2);
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  color: #fff;
  transition: all 0.2s;
}

.device-item.selected .device-checkbox {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-color: transparent;
}

.device-item-icon {
  font-size: 20px;
}

.device-item-name {
  color: #e0e0ff;
  font-size: 14px;
  font-weight: 500;
}

.device-controls {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.control-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.control-sub-label {
  color: #a0a0c0;
  font-size: 13px;
}

.switch-small {
  width: 44px;
  height: 24px;
  background: #3a3a5a;
  border-radius: 12px;
  position: relative;
  cursor: pointer;
  transition: background 0.3s;
}

.switch-small.active {
  background: linear-gradient(90deg, #667eea 0%, #764ba2 100%);
}

.switch-small-slider {
  width: 18px;
  height: 18px;
  background: white;
  border-radius: 50%;
  position: absolute;
  top: 3px;
  left: 3px;
  transition: transform 0.3s;
}

.switch-small.active .switch-small-slider {
  transform: translateX(20px);
}

.slider-small {
  width: 100%;
  height: 6px;
  border-radius: 3px;
  background: #3a3a5a;
  outline: none;
  -webkit-appearance: none;
  appearance: none;
  cursor: pointer;
}

.slider-small::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 16px;
  height: 16px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 50%;
  cursor: pointer;
}

.slider-small::-moz-range-thumb {
  width: 16px;
  height: 16px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 50%;
  cursor: pointer;
  border: none;
}

.temp-controls-small {
  display: flex;
  align-items: center;
  gap: 12px;
}

.temp-btn-small {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1px solid rgba(102, 126, 234, 0.3);
  background: rgba(102, 126, 234, 0.1);
  color: #667eea;
  font-size: 18px;
  font-weight: 300;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.temp-btn-small:hover {
  background: rgba(102, 126, 234, 0.2);
  border-color: #667eea;
}

.temp-display-small {
  color: #e0e0ff;
  font-size: 18px;
  font-weight: 600;
  min-width: 50px;
  text-align: center;
}

.mode-buttons-small {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.mode-btn-small {
  padding: 6px 14px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 6px;
  color: #a0a0c0;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s;
}

.mode-btn-small:hover {
  background: rgba(102, 126, 234, 0.1);
  border-color: rgba(102, 126, 234, 0.3);
}

.mode-btn-small.active {
  background: linear-gradient(135deg, rgba(102, 126, 234, 0.3) 0%, rgba(118, 75, 162, 0.2) 100%);
  border-color: #667eea;
  color: #667eea;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  padding: 16px 24px;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
}

.btn-cancel,
.btn-confirm {
  padding: 10px 28px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-cancel {
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  color: #a0a0c0;
}

.btn-cancel:hover {
  background: rgba(255, 255, 255, 0.1);
  color: #c0c0e0;
}

.btn-confirm {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border: none;
  color: white;
}

.btn-confirm:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 4px 16px rgba(102, 126, 234, 0.4);
}

.btn-confirm:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
