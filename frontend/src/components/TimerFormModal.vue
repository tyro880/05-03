<template>
  <div v-if="visible" class="modal-overlay" @click.self="handleClose">
    <div class="modal-container">
      <div class="modal-header">
        <h3>添加定时任务</h3>
        <button class="close-btn" @click="handleClose">×</button>
      </div>

      <div class="modal-body">
        <div class="form-group">
          <label class="form-label">任务名称</label>
          <input 
            type="text" 
            v-model="formData.name" 
            class="form-input"
            placeholder="例如：早上起床"
          />
        </div>

        <div class="form-group">
          <label class="form-label">执行场景</label>
          <select v-model="formData.sceneId" class="form-select">
            <option value="" disabled>请选择场景</option>
            <option v-for="scene in scenes" :key="scene.id" :value="scene.id">
              {{ scene.name }}
            </option>
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">执行时间</label>
          <input 
            type="time" 
            v-model="formData.time" 
            class="form-input"
          />
        </div>

        <div class="form-group">
          <label class="form-label">重复日期</label>
          <div class="days-selector">
            <button
              v-for="day in daysOptions"
              :key="day.value"
              class="day-btn"
              :class="{ active: formData.days.includes(day.value) }"
              @click="toggleDay(day.value)"
            >
              {{ day.label }}
            </button>
          </div>
        </div>

        <div class="form-group">
          <div class="toggle-row">
            <label class="form-label">启用任务</label>
            <div 
              class="switch-large"
              :class="{ active: formData.enabled }"
              @click="formData.enabled = !formData.enabled"
            >
              <div class="switch-large-slider"></div>
            </div>
          </div>
        </div>
      </div>

      <div class="modal-footer">
        <button class="btn-cancel" @click="handleClose">取消</button>
        <button class="btn-confirm" @click="handleSubmit" :disabled="!canSubmit">
          创建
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
  scenes: {
    type: Array,
    default: () => []
  }
});

const emit = defineEmits(['close', 'submit']);

const daysOptions = [
  { value: 0, label: '日' },
  { value: 1, label: '一' },
  { value: 2, label: '二' },
  { value: 3, label: '三' },
  { value: 4, label: '四' },
  { value: 5, label: '五' },
  { value: 6, label: '六' }
];

const formData = ref({
  name: '',
  sceneId: '',
  time: '',
  enabled: true,
  days: [0, 1, 2, 3, 4, 5, 6]
});

const canSubmit = computed(() => {
  return formData.value.name && 
         formData.value.sceneId && 
         formData.value.time && 
         formData.value.days.length > 0;
});

watch(() => props.visible, (newVal) => {
  if (newVal) {
    formData.value = {
      name: '',
      sceneId: '',
      time: '',
      enabled: true,
      days: [0, 1, 2, 3, 4, 5, 6]
    };
  }
});

const toggleDay = (dayValue) => {
  const index = formData.value.days.indexOf(dayValue);
  if (index !== -1) {
    formData.value.days.splice(index, 1);
  } else {
    formData.value.days.push(dayValue);
  }
};

const handleClose = () => {
  emit('close');
};

const handleSubmit = () => {
  if (!canSubmit.value) return;
  emit('submit', {
    name: formData.value.name,
    sceneId: formData.value.sceneId,
    time: formData.value.time,
    enabled: formData.value.enabled,
    days: [...formData.value.days].sort((a, b) => a - b)
  });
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
  max-width: 420px;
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

.days-selector {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.day-btn {
  width: 40px;
  height: 40px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.05);
  color: #a0a0c0;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.day-btn:hover {
  background: rgba(102, 126, 234, 0.1);
  border-color: rgba(102, 126, 234, 0.3);
}

.day-btn.active {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-color: transparent;
  color: white;
}

.toggle-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.switch-large {
  width: 56px;
  height: 28px;
  background: #3a3a5a;
  border-radius: 14px;
  position: relative;
  cursor: pointer;
  transition: background 0.3s;
}

.switch-large.active {
  background: linear-gradient(90deg, #667eea 0%, #764ba2 100%);
}

.switch-large-slider {
  width: 22px;
  height: 22px;
  background: white;
  border-radius: 50%;
  position: absolute;
  top: 3px;
  left: 3px;
  transition: transform 0.3s;
}

.switch-large.active .switch-large-slider {
  transform: translateX(28px);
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
