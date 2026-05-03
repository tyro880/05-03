<template>
  <div class="energy-analysis-container">
    <div class="energy-analysis-header">
      <h1>📊 能耗分析</h1>
      <button class="back-btn" @click="goBack">
        <span class="back-icon">←</span>
        返回首页
      </button>
    </div>

    <div class="summary-cards">
      <div class="summary-card">
        <div class="card-icon">⚡</div>
        <div class="card-content">
          <div class="card-value">{{ analysisData?.summary?.totalUsage || 0 }}</div>
          <div class="card-label">总能耗 (kWh)</div>
        </div>
      </div>
      <div class="summary-card">
        <div class="card-icon">📅</div>
        <div class="card-content">
          <div class="card-value">{{ analysisData?.summary?.todayUsage || 0 }}</div>
          <div class="card-label">今日能耗 (kWh)</div>
        </div>
      </div>
      <div class="summary-card">
        <div class="card-icon" :class="analysisData?.summary?.usageChange > 0 ? 'trend-up' : analysisData?.summary?.usageChange < 0 ? 'trend-down' : ''">
          {{ analysisData?.summary?.usageChange > 0 ? '↗' : analysisData?.summary?.usageChange < 0 ? '↘' : '→' }}
        </div>
        <div class="card-content">
          <div class="card-value" :class="analysisData?.summary?.usageChange > 0 ? 'text-up' : analysisData?.summary?.usageChange < 0 ? 'text-down' : ''">
            {{ (analysisData?.summary?.usageChange || 0) > 0 ? '+' : '' }}{{ analysisData?.summary?.usageChange || 0 }}%
          </div>
          <div class="card-label">较昨日变化</div>
        </div>
      </div>
      <div class="summary-card">
        <div class="card-icon">🔌</div>
        <div class="card-content">
          <div class="card-value">{{ analysisData?.summary?.activeDevices || 0 }}/{{ analysisData?.summary?.totalDevices || 0 }}</div>
          <div class="card-label">运行设备数</div>
        </div>
      </div>
    </div>

    <div class="charts-section">
      <div class="chart-card">
        <div class="chart-card-header">
          <h3>🏠 各房间用电占比</h3>
        </div>
        <div ref="roomChartRef" class="chart-container"></div>
      </div>

      <div class="chart-card large-chart">
        <div class="chart-card-header">
          <h3>📈 近30天用电趋势</h3>
        </div>
        <div ref="trendChartRef" class="chart-container"></div>
      </div>
    </div>

    <div class="bottom-section">
      <div class="chart-card">
        <div class="chart-card-header">
          <h3>🏆 设备能耗排行榜</h3>
        </div>
        <div class="ranking-list">
          <div
            v-for="(device, index) in analysisData?.deviceRanking"
            :key="device.id"
            class="ranking-item"
            :class="'rank-' + (index + 1)"
          >
            <div class="rank-number">{{ index + 1 }}</div>
            <div class="device-icon">{{ device.icon }}</div>
            <div class="device-info">
              <div class="device-name">{{ device.name }}</div>
              <div class="device-location">{{ device.roomName }} · {{ device.typeName }}</div>
            </div>
            <div class="device-status" :class="device.status ? 'active' : 'inactive'">
              {{ device.status ? '运行中' : '已关闭' }}
            </div>
            <div class="device-energy">
              <span class="energy-value">{{ device.energy }}</span>
              <span class="energy-unit">kWh</span>
            </div>
          </div>
        </div>
      </div>

      <div class="chart-card">
        <div class="chart-card-header">
          <h3>💡 节能建议</h3>
        </div>
        <div class="tips-list">
          <div
            v-for="(tip, index) in analysisData?.energyTips"
            :key="index"
            class="tip-item"
            :class="'tip-' + tip.type"
          >
            <div class="tip-icon">{{ tip.icon }}</div>
            <div class="tip-content">
              <div class="tip-title">{{ tip.title }}</div>
              <div class="tip-description">{{ tip.description }}</div>
            </div>
            <div class="tip-priority" :class="'priority-' + tip.priority">
              {{ tip.priority === 'high' ? '高' : tip.priority === 'medium' ? '中' : '低' }}
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, onUnmounted, watch, nextTick } from 'vue';
import * as echarts from 'echarts';
import { energyApi } from '../api';

const emit = defineEmits(['go-back']);

const analysisData = reactive({
  summary: null,
  roomUsage: [],
  trendData: [],
  deviceRanking: [],
  energyTips: []
});

const roomChartRef = ref(null);
const trendChartRef = ref(null);
let roomChartInstance = null;
let trendChartInstance = null;

const goBack = () => {
  emit('go-back');
};

const loadEnergyAnalysis = async () => {
  try {
    console.log('请求 /api/energy/analysis...');
    const response = await energyApi.getEnergyAnalysis();
    console.log('能耗分析响应:', response.data);
    
    if (response.data.success) {
      Object.assign(analysisData, response.data.data);
      console.log('能耗分析数据:', analysisData);
      
      nextTick(() => {
        initRoomChart();
        initTrendChart();
      });
    }
  } catch (error) {
    console.error('加载能耗分析数据失败:', error);
  }
};

const initRoomChart = () => {
  if (!roomChartRef.value) return;

  if (roomChartInstance) {
    roomChartInstance.dispose();
  }

  roomChartInstance = echarts.init(roomChartRef.value);

  const colors = ['#667eea', '#f093fb', '#4ecdc4', '#45b7d1', '#96e6a1'];
  const data = analysisData.roomUsage || [];

  const option = {
    tooltip: {
      trigger: 'item',
      formatter: '{b}: {c}% ({d}%)',
      backgroundColor: 'rgba(15, 15, 35, 0.95)',
      borderColor: 'rgba(102, 126, 234, 0.5)',
      textStyle: {
        color: '#e0e0ff'
      }
    },
    legend: {
      orient: 'vertical',
      right: '5%',
      top: 'center',
      itemWidth: 12,
      itemHeight: 12,
      textStyle: {
        color: '#a0a0c0',
        fontSize: 13
      }
    },
    series: [
      {
        name: '用电占比',
        type: 'pie',
        radius: ['40%', '70%'],
        center: ['35%', '50%'],
        avoidLabelOverlap: false,
        itemStyle: {
          borderRadius: 8,
          borderColor: '#0f0f23',
          borderWidth: 3
        },
        label: {
          show: false,
          position: 'center'
        },
        emphasis: {
          label: {
            show: true,
            fontSize: 16,
            fontWeight: 'bold',
            color: '#e0e0ff',
            formatter: '{b}\n{c}%'
          }
        },
        labelLine: {
          show: false
        },
        data: data.map((item, index) => ({
          value: item.value,
          name: item.name,
          itemStyle: {
            color: colors[index % colors.length]
          }
        }))
      }
    ]
  };

  roomChartInstance.setOption(option);
};

const initTrendChart = () => {
  if (!trendChartRef.value) return;

  if (trendChartInstance) {
    trendChartInstance.dispose();
  }

  trendChartInstance = echarts.init(trendChartRef.value);

  const data = analysisData.trendData || [];

  const option = {
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(15, 15, 35, 0.95)',
      borderColor: 'rgba(102, 126, 234, 0.5)',
      textStyle: {
        color: '#e0e0ff'
      },
      axisPointer: {
        type: 'cross',
        lineStyle: {
          color: 'rgba(102, 126, 234, 0.5)'
        }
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
      boundaryGap: false,
      data: data.map(item => item.date),
      axisLabel: {
        color: '#a0a0c0',
        fontSize: 11,
        interval: Math.floor(data.length / 6)
      },
      axisLine: {
        lineStyle: {
          color: '#4a4a6a'
        }
      }
    },
    yAxis: {
      type: 'value',
      name: '用电量 (kWh)',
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
        type: 'line',
        stack: 'Total',
        smooth: true,
        symbol: 'circle',
        symbolSize: 6,
        data: data.map(item => item.usage),
        lineStyle: {
          width: 3,
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 1,
            y2: 0,
            colorStops: [
              { offset: 0, color: '#667eea' },
              { offset: 1, color: '#764ba2' }
            ]
          }
        },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(102, 126, 234, 0.3)' },
              { offset: 1, color: 'rgba(102, 126, 234, 0.05)' }
            ]
          }
        },
        itemStyle: {
          color: '#667eea'
        }
      }
    ]
  };

  trendChartInstance.setOption(option);
};

watch(() => analysisData.roomUsage, () => {
  nextTick(() => {
    initRoomChart();
  });
}, { deep: true });

watch(() => analysisData.trendData, () => {
  nextTick(() => {
    initTrendChart();
  });
}, { deep: true });

onMounted(() => {
  console.log('EnergyAnalysis 组件已挂载');
  loadEnergyAnalysis();

  window.addEventListener('resize', handleResize);
});

const handleResize = () => {
  if (roomChartInstance) {
    roomChartInstance.resize();
  }
  if (trendChartInstance) {
    trendChartInstance.resize();
  }
};

onUnmounted(() => {
  if (roomChartInstance) {
    roomChartInstance.dispose();
    roomChartInstance = null;
  }
  if (trendChartInstance) {
    trendChartInstance.dispose();
    trendChartInstance = null;
  }
  window.removeEventListener('resize', handleResize);
});
</script>

<style scoped>
.energy-analysis-container {
  width: 100%;
  height: 100%;
  padding: 24px;
  overflow-y: auto;
  background: linear-gradient(180deg, #1a1a2e 0%, #0f0f23 100%);
}

.energy-analysis-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24px;
}

.energy-analysis-header h1 {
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

.summary-cards {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 20px;
  margin-bottom: 24px;
}

.summary-card {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px;
  background: rgba(255, 255, 255, 0.03);
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  transition: all 0.3s ease;
}

.summary-card:hover {
  background: rgba(255, 255, 255, 0.05);
  border-color: rgba(102, 126, 234, 0.3);
  transform: translateY(-2px);
}

.card-icon {
  width: 50px;
  height: 50px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28px;
  background: linear-gradient(135deg, rgba(102, 126, 234, 0.2) 0%, rgba(118, 75, 162, 0.2) 100%);
  border-radius: 12px;
}

.card-icon.trend-up {
  background: linear-gradient(135deg, rgba(245, 87, 108, 0.2) 0%, rgba(240, 147, 251, 0.2) 100%);
}

.card-icon.trend-down {
  background: linear-gradient(135deg, rgba(34, 197, 94, 0.2) 0%, rgba(16, 185, 129, 0.2) 100%);
}

.card-content {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.card-value {
  color: #e0e0ff;
  font-size: 24px;
  font-weight: 600;
}

.card-value.text-up {
  color: #f5576c;
}

.card-value.text-down {
  color: #22c55e;
}

.card-label {
  color: #8080a0;
  font-size: 13px;
}

.charts-section {
  display: grid;
  grid-template-columns: 1fr 2fr;
  gap: 20px;
  margin-bottom: 24px;
}

.chart-card {
  background: rgba(255, 255, 255, 0.03);
  border-radius: 16px;
  border: 1px solid rgba(255, 255, 255, 0.08);
  padding: 20px;
}

.chart-card-header {
  margin-bottom: 16px;
}

.chart-card-header h3 {
  color: #c0c0e0;
  font-size: 16px;
  font-weight: 600;
}

.chart-container {
  width: 100%;
  height: 300px;
}

.bottom-section {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
}

.ranking-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: 400px;
  overflow-y: auto;
  padding-right: 8px;
}

.ranking-list::-webkit-scrollbar {
  width: 6px;
}

.ranking-list::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 3px;
}

.ranking-list::-webkit-scrollbar-thumb {
  background: rgba(102, 126, 234, 0.3);
  border-radius: 3px;
}

.ranking-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  background: rgba(255, 255, 255, 0.03);
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.05);
  transition: all 0.3s ease;
}

.ranking-item:hover {
  background: rgba(255, 255, 255, 0.06);
  border-color: rgba(102, 126, 234, 0.2);
}

.ranking-item.rank-1 {
  background: linear-gradient(135deg, rgba(255, 215, 0, 0.1) 0%, rgba(255, 215, 0, 0.02) 100%);
  border-color: rgba(255, 215, 0, 0.3);
}

.ranking-item.rank-2 {
  background: linear-gradient(135deg, rgba(192, 192, 192, 0.1) 0%, rgba(192, 192, 192, 0.02) 100%);
  border-color: rgba(192, 192, 192, 0.3);
}

.ranking-item.rank-3 {
  background: linear-gradient(135deg, rgba(205, 127, 50, 0.1) 0%, rgba(205, 127, 50, 0.02) 100%);
  border-color: rgba(205, 127, 50, 0.3);
}

.rank-number {
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(102, 126, 234, 0.2);
  border-radius: 8px;
  color: #667eea;
  font-weight: 600;
  font-size: 14px;
}

.ranking-item.rank-1 .rank-number {
  background: linear-gradient(135deg, #ffd700 0%, #ffed4a 100%);
  color: #1a1a2e;
}

.ranking-item.rank-2 .rank-number {
  background: linear-gradient(135deg, #c0c0c0 0%, #e5e5e5 100%);
  color: #1a1a2e;
}

.ranking-item.rank-3 .rank-number {
  background: linear-gradient(135deg, #cd7f32 0%, #d4a574 100%);
  color: #1a1a2e;
}

.device-icon {
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(102, 126, 234, 0.15);
  border-radius: 10px;
  font-size: 22px;
}

.device-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.device-name {
  color: #e0e0ff;
  font-size: 14px;
  font-weight: 500;
}

.device-location {
  color: #8080a0;
  font-size: 12px;
}

.device-status {
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
}

.device-status.active {
  background: rgba(34, 197, 94, 0.15);
  color: #22c55e;
  border: 1px solid rgba(34, 197, 94, 0.3);
}

.device-status.inactive {
  background: rgba(128, 128, 160, 0.15);
  color: #8080a0;
  border: 1px solid rgba(128, 128, 160, 0.3);
}

.device-energy {
  display: flex;
  align-items: baseline;
  gap: 4px;
}

.energy-value {
  color: #667eea;
  font-size: 18px;
  font-weight: 600;
}

.energy-unit {
  color: #8080a0;
  font-size: 12px;
}

.tips-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: 400px;
  overflow-y: auto;
  padding-right: 8px;
}

.tips-list::-webkit-scrollbar {
  width: 6px;
}

.tips-list::-webkit-scrollbar-track {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 3px;
}

.tips-list::-webkit-scrollbar-thumb {
  background: rgba(102, 126, 234, 0.3);
  border-radius: 3px;
}

.tip-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.05);
  transition: all 0.3s ease;
}

.tip-item:hover {
  transform: translateX(4px);
}

.tip-item.tip-warning {
  background: rgba(245, 87, 108, 0.08);
  border-color: rgba(245, 87, 108, 0.2);
}

.tip-item.tip-info {
  background: rgba(102, 126, 234, 0.08);
  border-color: rgba(102, 126, 234, 0.2);
}

.tip-item.tip-success {
  background: rgba(34, 197, 94, 0.08);
  border-color: rgba(34, 197, 94, 0.2);
}

.tip-icon {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 10px;
  font-size: 18px;
  flex-shrink: 0;
}

.tip-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tip-title {
  color: #e0e0ff;
  font-size: 14px;
  font-weight: 500;
}

.tip-description {
  color: #a0a0c0;
  font-size: 12px;
  line-height: 1.5;
}

.tip-priority {
  padding: 3px 8px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 500;
  flex-shrink: 0;
}

.tip-priority.priority-high {
  background: rgba(245, 87, 108, 0.2);
  color: #f5576c;
  border: 1px solid rgba(245, 87, 108, 0.3);
}

.tip-priority.priority-medium {
  background: rgba(250, 204, 21, 0.2);
  color: #facc15;
  border: 1px solid rgba(250, 204, 21, 0.3);
}

.tip-priority.priority-low {
  background: rgba(34, 197, 94, 0.2);
  color: #22c55e;
  border: 1px solid rgba(34, 197, 94, 0.3);
}

@media (max-width: 1200px) {
  .summary-cards {
    grid-template-columns: repeat(2, 1fr);
  }
  
  .charts-section {
    grid-template-columns: 1fr;
  }
  
  .bottom-section {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .summary-cards {
    grid-template-columns: 1fr;
  }
}
</style>