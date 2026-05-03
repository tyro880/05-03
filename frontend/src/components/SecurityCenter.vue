<template>
  <div class="security-center-container">
    <div class="security-header">
      <h1>🛡️ 安防中心</h1>
      <button class="back-btn" @click="goBack">
        <span class="back-icon">←</span>
        返回首页
      </button>
    </div>

    <div class="arm-disarm-section">
      <div class="arm-status-info">
        <div class="status-icon" :class="{ 'armed': isArmed, 'arming': isArming, 'disarmed': !isArmed && !isArming }">
          {{ isArmed ? '🔒' : isArming ? '⏱️' : '🔓' }}
        </div>
        <div class="status-text">
          <span :class="{ 'armed-text': isArmed, 'arming-text': isArming, 'disarmed-text': !isArmed && !isArming }">
            {{ isArmed ? '已布防' : isArming ? `布防倒计时 ${armingCountdown}秒` : '已撤防' }}
          </span>
        </div>
      </div>
      
      <div class="arm-buttons">
        <button 
          class="arm-btn arm-btn-arm" 
          :class="{ 'disabled': isArmed || isArming, 'flashing': isArming }"
          :disabled="isArmed || isArming"
          @click="handleArm"
        >
          🛡️ 一键布防
        </button>
        <button 
          class="arm-btn arm-btn-disarm" 
          :class="{ 'disabled': !isArmed && !isArming }"
          :disabled="!isArmed && !isArming"
          @click="handleDisarm"
        >
          🔓 撤防
        </button>
      </div>
    </div>

    <div class="devices-section">
      <div class="section-header">
        <h3>📹 传感器状态</h3>
        <span class="device-count">{{ sensors.length }} 个传感器</span>
      </div>
      
      <div class="devices-grid">
        <div 
          v-for="sensor in sensors" 
          :key="sensor.id" 
          class="sensor-card"
          :class="{ 
            'triggered': sensor.triggered, 
            'offline': !sensor.online,
            'door-open': sensor.triggered && (sensor.type === 'door_sensor' || sensor.type === 'window_sensor')
          }"
        >
          <div class="sensor-icon">
            {{ getSensorIcon(sensor.type) }}
          </div>
          <div class="sensor-info">
            <div class="sensor-name">{{ sensor.name }}</div>
            <div class="sensor-location">{{ sensor.location }}</div>
          </div>
          <div class="sensor-status">
            <span class="status-badge" :class="getStatusBadgeClass(sensor)">
              {{ getStatusText(sensor) }}
            </span>
          </div>
          <div class="sensor-actions">
            <button 
              class="simulate-btn" 
              @click="handleSimulateTrigger(sensor.id)"
              :disabled="!sensor.online"
            >
              模拟触发
            </button>
          </div>
        </div>
      </div>
    </div>

    <div class="alarm-records-section">
      <div class="section-header">
        <h3>📋 报警记录</h3>
        <button class="refresh-btn" @click="loadSecurityStatus">
          🔄 刷新
        </button>
      </div>
      
      <div class="timeline-container">
        <div v-if="alarmRecords.length === 0" class="no-records">
          <div class="no-records-icon">📭</div>
          <div class="no-records-text">暂无报警记录</div>
        </div>
        
        <div v-else class="timeline">
          <div 
            v-for="(record, index) in alarmRecords" 
            :key="record.id" 
            class="timeline-item"
          >
            <div class="timeline-dot"></div>
            <div class="timeline-content">
              <div class="timeline-time">{{ record.timeStr }}</div>
              <div class="timeline-message">{{ record.timeStr }} {{ record.message }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="isAlarmActive" class="alarm-overlay">
      <div class="alarm-content">
        <div class="alarm-icon blinking">🚨</div>
        <div class="alarm-title">安防报警</div>
        <div class="alarm-device-info">
          <div class="alarm-device-label">触发设备</div>
          <div class="alarm-device-name">{{ alarmTriggeredBy?.name || '未知设备' }}</div>
        </div>
        <div class="alarm-time-info">
          <div class="alarm-time-label">触发时间</div>
          <div class="alarm-time-value">{{ currentAlarmTime }}</div>
        </div>
        <button class="dismiss-alarm-btn" @click="handleDismissAlarm">
          解除报警
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, onUnmounted, computed } from 'vue';
import { securityApi } from '../api';

const emit = defineEmits(['go-back']);

const isArmed = ref(false);
const isArming = ref(false);
const armingCountdown = ref(0);
const isAlarmActive = ref(false);
const alarmTriggeredBy = ref(null);
const alarmTriggeredAt = ref(null);
const sensors = ref([]);
const alarmRecords = ref([]);

let statusRefreshTimer = null;
let armingTimer = null;
let alarmTimeTimer = null;

const currentAlarmTime = computed(() => {
  if (!alarmTriggeredAt.value) return '--:--:--';
  const date = new Date(alarmTriggeredAt.value);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;
});

const goBack = () => {
  emit('go-back');
};

const getSensorIcon = (type) => {
  const icons = {
    door_sensor: '🚪',
    window_sensor: '🪟',
    camera: '📹',
    motion_sensor: '👁️'
  };
  return icons[type] || '📱';
};

const getStatusText = (sensor) => {
  if (!sensor.online) return '离线';
  if (sensor.triggered) {
    if (sensor.type === 'door_sensor' || sensor.type === 'window_sensor') {
      return '已打开';
    }
    return '已触发';
  }
  return '在线';
};

const getStatusBadgeClass = (sensor) => {
  if (!sensor.online) return 'status-offline';
  if (sensor.triggered) {
    if (sensor.type === 'door_sensor' || sensor.type === 'window_sensor') {
      return 'status-open';
    }
    return 'status-triggered';
  }
  return 'status-online';
};

const loadSecurityStatus = async () => {
  try {
    const response = await securityApi.getStatus();
    
    if (response.data.success) {
      const data = response.data.data;
      
      isArmed.value = data.isArmed;
      isArming.value = data.armingCountdown > 0;
      armingCountdown.value = data.armingCountdown;
      isAlarmActive.value = data.isAlarmActive;
      alarmTriggeredBy.value = data.alarmTriggeredBy;
      alarmTriggeredAt.value = data.alarmTriggeredAt;
      sensors.value = data.sensors || [];
      alarmRecords.value = data.alarmRecords || [];
      
      if (isArming.value && !armingTimer) {
        startArmingCountdown();
      }
    }
  } catch (error) {
    console.error('加载安防状态失败:', error);
  }
};

const handleArm = async () => {
  try {
    const response = await securityApi.arm();
    
    if (response.data.success) {
      isArming.value = true;
      armingCountdown.value = response.data.data.countdown || 30;
      startArmingCountdown();
    }
  } catch (error) {
    console.error('布防失败:', error);
  }
};

const handleDisarm = async () => {
  try {
    const response = await securityApi.disarm();
    
    if (response.data.success) {
      isArmed.value = false;
      isArming.value = false;
      armingCountdown.value = 0;
      
      if (armingTimer) {
        clearInterval(armingTimer);
        armingTimer = null;
      }
      
      console.log('撤防成功');
    }
  } catch (error) {
    console.error('撤防失败:', error);
  }
};

const handleSimulateTrigger = async (deviceId) => {
  try {
    const response = await securityApi.simulateTrigger(deviceId);
    
    if (response.data.success) {
      console.log('模拟触发成功:', response.data.message);
      await loadSecurityStatus();
    }
  } catch (error) {
    console.error('模拟触发失败:', error);
  }
};

const handleDismissAlarm = async () => {
  try {
    const response = await securityApi.dismissAlarm();
    
    if (response.data.success) {
      isAlarmActive.value = false;
      alarmTriggeredBy.value = null;
      alarmTriggeredAt.value = null;
      
      if (alarmTimeTimer) {
        clearInterval(alarmTimeTimer);
        alarmTimeTimer = null;
      }
      
      await loadSecurityStatus();
      console.log('报警已解除');
    }
  } catch (error) {
    console.error('解除报警失败:', error);
  }
};

const startArmingCountdown = () => {
  if (armingTimer) {
    clearInterval(armingTimer);
  }
  
  armingTimer = setInterval(() => {
    if (armingCountdown.value > 0) {
      armingCountdown.value--;
    } else {
      clearInterval(armingTimer);
      armingTimer = null;
      isArming.value = false;
      isArmed.value = true;
    }
  }, 1000);
};

const startStatusRefresh = () => {
  if (statusRefreshTimer) {
    clearInterval(statusRefreshTimer);
  }
  
  loadSecurityStatus();
  
  statusRefreshTimer = setInterval(() => {
    loadSecurityStatus();
  }, 2000);
};

const stopStatusRefresh = () => {
  if (statusRefreshTimer) {
    clearInterval(statusRefreshTimer);
    statusRefreshTimer = null;
  }
  
  if (armingTimer) {
    clearInterval(armingTimer);
    armingTimer = null;
  }
  
  if (alarmTimeTimer) {
    clearInterval(alarmTimeTimer);
    alarmTimeTimer = null;
  }
};

onMounted(() => {
  console.log('SecurityCenter 组件已挂载');
  startStatusRefresh();
});

onUnmounted(() => {
  stopStatusRefresh();
});
</script>

<style scoped>
.security-center-container {
  width: 100%;
  height: 100%;
  padding: 24px;
  overflow-y: auto;
  background: linear-gradient(180deg, #1a1a2e 0%, #0f0f23 100%);
}

.security-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24px;
}

.security-header h1 {
  color: #e0e0ff;
  font-size: 28px;
  font-weight: 600;
}

.back-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 20px;
  background: rgba(102, 126, 234, 0.15);
  border: 1px solid rgba(102, 126, 234, 0.4);
  border-radius: 10px;
  color: #667eea;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.3s ease;
}

.back-btn:hover {
  background: rgba(102, 126, 234, 0.25);
  border-color: rgba(102, 126, 234, 0.6);
  transform: translateX(-2px);
}

.back-icon {
  font-size: 16px;
}

.arm-disarm-section {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 24px;
  background: rgba(255, 255, 255, 0.03);
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  margin-bottom: 24px;
}

.arm-status-info {
  display: flex;
  align-items: center;
  gap: 16px;
}

.status-icon {
  width: 64px;
  height: 64px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 32px;
  border-radius: 16px;
  transition: all 0.3s ease;
}

.status-icon.armed {
  background: linear-gradient(135deg, rgba(245, 87, 108, 0.3) 0%, rgba(240, 147, 251, 0.3) 100%);
  border: 2px solid rgba(245, 87, 108, 0.5);
  animation: armedPulse 2s infinite;
}

.status-icon.arming {
  background: linear-gradient(135deg, rgba(250, 204, 21, 0.3) 0%, rgba(245, 158, 11, 0.3) 100%);
  border: 2px solid rgba(250, 204, 21, 0.5);
  animation: armingPulse 1s infinite;
}

.status-icon.disarmed {
  background: linear-gradient(135deg, rgba(34, 197, 94, 0.3) 0%, rgba(16, 185, 129, 0.3) 100%);
  border: 2px solid rgba(34, 197, 94, 0.5);
}

@keyframes armedPulse {
  0%, 100% {
    box-shadow: 0 0 0 0 rgba(245, 87, 108, 0.4);
  }
  50% {
    box-shadow: 0 0 0 12px rgba(245, 87, 108, 0);
  }
}

@keyframes armingPulse {
  0%, 100% {
    box-shadow: 0 0 0 0 rgba(250, 204, 21, 0.4);
  }
  50% {
    box-shadow: 0 0 0 12px rgba(250, 204, 21, 0);
  }
}

.status-text {
  font-size: 24px;
  font-weight: 600;
}

.armed-text {
  color: #f5576c;
}

.arming-text {
  color: #facc15;
}

.disarmed-text {
  color: #22c55e;
}

.arm-buttons {
  display: flex;
  gap: 16px;
}

.arm-btn {
  padding: 16px 32px;
  border-radius: 12px;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s ease;
  border: none;
}

.arm-btn-arm {
  background: linear-gradient(135deg, #f5576c 0%, #f093fb 100%);
  color: white;
  box-shadow: 0 4px 15px rgba(245, 87, 108, 0.4);
}

.arm-btn-arm:hover:not(.disabled) {
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(245, 87, 108, 0.5);
}

.arm-btn-arm.disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.arm-btn-arm.flashing {
  animation: buttonFlash 0.5s infinite;
}

@keyframes buttonFlash {
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0.6;
  }
}

.arm-btn-disarm {
  background: linear-gradient(135deg, #22c55e 0%, #10b981 100%);
  color: white;
  box-shadow: 0 4px 15px rgba(34, 197, 94, 0.4);
}

.arm-btn-disarm:hover:not(.disabled) {
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(34, 197, 94, 0.5);
}

.arm-btn-disarm.disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.devices-section,
.alarm-records-section {
  background: rgba(255, 255, 255, 0.03);
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  padding: 20px;
  margin-bottom: 24px;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.section-header h3 {
  color: #c0c0e0;
  font-size: 18px;
  font-weight: 600;
}

.device-count {
  color: #8080a0;
  font-size: 14px;
}

.refresh-btn {
  padding: 8px 16px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 13px;
  cursor: pointer;
  transition: all 0.3s ease;
}

.refresh-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
}

.devices-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
}

.sensor-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px;
  background: rgba(255, 255, 255, 0.03);
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.05);
  transition: all 0.3s ease;
}

.sensor-card:hover {
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(102, 126, 234, 0.2);
}

.sensor-card.triggered {
  background: rgba(245, 87, 108, 0.08);
  border-color: rgba(245, 87, 108, 0.3);
}

.sensor-card.offline {
  background: rgba(128, 128, 160, 0.1);
  border-color: rgba(128, 128, 160, 0.3);
  opacity: 0.7;
}

.sensor-card.door-open {
  animation: doorOpenPulse 1.5s infinite;
}

@keyframes doorOpenPulse {
  0%, 100% {
    box-shadow: 0 0 0 0 rgba(245, 87, 108, 0.3);
  }
  50% {
    box-shadow: 0 0 0 8px rgba(245, 87, 108, 0);
  }
}

.sensor-icon {
  width: 48px;
  height: 48px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(102, 126, 234, 0.15);
  border-radius: 12px;
  font-size: 24px;
  flex-shrink: 0;
}

.sensor-card.triggered .sensor-icon {
  background: rgba(245, 87, 108, 0.2);
}

.sensor-card.offline .sensor-icon {
  background: rgba(128, 128, 160, 0.2);
}

.sensor-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sensor-name {
  color: #e0e0ff;
  font-size: 15px;
  font-weight: 500;
}

.sensor-location {
  color: #8080a0;
  font-size: 12px;
}

.sensor-status {
  display: flex;
  align-items: center;
}

.status-badge {
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
}

.status-online {
  background: rgba(34, 197, 94, 0.15);
  color: #22c55e;
  border: 1px solid rgba(34, 197, 94, 0.3);
}

.status-offline {
  background: rgba(128, 128, 160, 0.15);
  color: #8080a0;
  border: 1px solid rgba(128, 128, 160, 0.3);
}

.status-triggered {
  background: rgba(245, 87, 108, 0.15);
  color: #f5576c;
  border: 1px solid rgba(245, 87, 108, 0.3);
}

.status-open {
  background: rgba(245, 87, 108, 0.2);
  color: #f5576c;
  border: 1px solid rgba(245, 87, 108, 0.4);
  animation: statusOpenFlash 1s infinite;
}

@keyframes statusOpenFlash {
  0%, 100% {
    opacity: 1;
  }
  50% {
    opacity: 0.7;
  }
}

.sensor-actions {
  display: flex;
  align-items: center;
}

.simulate-btn {
  padding: 6px 12px;
  background: rgba(102, 126, 234, 0.2);
  border: 1px solid rgba(102, 126, 234, 0.4);
  border-radius: 6px;
  color: #667eea;
  font-size: 12px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.simulate-btn:hover:not(:disabled) {
  background: rgba(102, 126, 234, 0.3);
  border-color: rgba(102, 126, 234, 0.6);
}

.simulate-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.timeline-container {
  max-height: 300px;
  overflow-y: auto;
  padding-right: 8px;
}

.timeline-container::-webkit-scrollbar {
  width: 6px;
}

.timeline-container::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 3px;
}

.timeline-container::-webkit-scrollbar-thumb {
  background: rgba(102, 126, 234, 0.3);
  border-radius: 3px;
}

.no-records {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px 20px;
}

.no-records-icon {
  font-size: 48px;
  margin-bottom: 12px;
}

.no-records-text {
  color: #606080;
  font-size: 14px;
}

.timeline {
  position: relative;
  padding-left: 24px;
}

.timeline::before {
  content: '';
  position: absolute;
  left: 6px;
  top: 8px;
  bottom: 8px;
  width: 2px;
  background: rgba(102, 126, 234, 0.2);
}

.timeline-item {
  position: relative;
  padding-bottom: 16px;
}

.timeline-item:last-child {
  padding-bottom: 0;
}

.timeline-dot {
  position: absolute;
  left: -18px;
  top: 4px;
  width: 10px;
  height: 10px;
  background: linear-gradient(135deg, #f5576c 0%, #f093fb 100%);
  border-radius: 50%;
  border: 2px solid #0f0f23;
}

.timeline-content {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.timeline-time {
  color: #667eea;
  font-size: 12px;
  font-weight: 500;
}

.timeline-message {
  color: #c0c0e0;
  font-size: 14px;
}

.alarm-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 9999;
  background: rgba(245, 87, 108, 0.95);
  display: flex;
  align-items: center;
  justify-content: center;
  animation: alarmOverlayFlash 0.5s infinite alternate;
}

@keyframes alarmOverlayFlash {
  0% {
    background: rgba(245, 87, 108, 0.9);
  }
  100% {
    background: rgba(220, 38, 38, 0.95);
  }
}

.alarm-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 24px;
  padding: 48px;
  background: rgba(0, 0, 0, 0.3);
  border-radius: 24px;
  border: 2px solid rgba(255, 255, 255, 0.2);
}

.alarm-icon {
  font-size: 80px;
}

.blinking {
  animation: iconBlink 0.5s infinite;
}

@keyframes iconBlink {
  0%, 100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.5;
    transform: scale(1.1);
  }
}

.alarm-title {
  font-size: 48px;
  font-weight: 700;
  color: white;
  text-shadow: 0 0 20px rgba(0, 0, 0, 0.5);
}

.alarm-device-info,
.alarm-time-info {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.alarm-device-label,
.alarm-time-label {
  font-size: 16px;
  color: rgba(255, 255, 255, 0.7);
}

.alarm-device-name {
  font-size: 28px;
  font-weight: 600;
  color: #facc15;
}

.alarm-time-value {
  font-size: 24px;
  font-weight: 600;
  color: white;
}

.dismiss-alarm-btn {
  margin-top: 24px;
  padding: 16px 48px;
  background: rgba(255, 255, 255, 0.2);
  border: 2px solid rgba(255, 255, 255, 0.4);
  border-radius: 12px;
  color: white;
  font-size: 20px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s ease;
}

.dismiss-alarm-btn:hover {
  background: rgba(255, 255, 255, 0.3);
  border-color: rgba(255, 255, 255, 0.6);
  transform: scale(1.05);
}

@media (max-width: 1024px) {
  .arm-disarm-section {
    flex-direction: column;
    gap: 20px;
  }
  
  .arm-buttons {
    width: 100%;
    justify-content: center;
  }
  
  .devices-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

@media (max-width: 768px) {
  .devices-grid {
    grid-template-columns: 1fr;
  }
  
  .arm-buttons {
    flex-direction: column;
    width: 100%;
  }
  
  .arm-btn {
    width: 100%;
  }
}
</style>
