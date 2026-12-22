import React, { useState, useEffect, useMemo } from 'react';
import axios from 'axios';
import { useRealtime } from '../services/realtimeService';
import '../index.css';
import { formatVehicleDisplayName } from '../utils/vehicleDisplayHelper';
import { FormattedDateInput } from './FormattedDateInput';

const GuideTimelineCalendar = ({ guides, guideSchedules, selectedMonth, currentYear }) => {
    let year, month;
    if (selectedMonth === 'all' || !selectedMonth) {
        year = currentYear || new Date().getFullYear();
        month = new Date().getMonth() + 1;
    } else {
        const parts = selectedMonth.split('-');
        year = Number(parts[0]) || currentYear || new Date().getFullYear();
        month = Number(parts[1]) || (new Date().getMonth() + 1);
    }

    const daysInMonth = new Date(year, month, 0).getDate();
    const daysArray = Array.from({ length: daysInMonth }, (_, i) => i + 1);

    const monthStart = new Date(year, month - 1, 1).getTime();
    const monthEnd = new Date(year, month, 0, 23, 59, 59).getTime();

    const getGuideTasks = (guideId) => {
        return guideSchedules.filter(sch => {
            if (sch.guide_id !== guideId) return false;
            const dStart = new Date(sch.departure_date).getTime();
            const dEnd = new Date(sch.return_date).getTime();
            return (dStart <= monthEnd && dEnd >= monthStart);
        });
    };

    return (
        <div style={{ marginTop: '32px', background: '#fff', borderRadius: '24px', boxShadow: '0 4px 20px rgba(0,0,0,0.03)', border: '1px solid #f3f4f6', overflow: 'hidden' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #f3f4f6', background: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                    <h3 style={{ margin: 0, fontSize: '18px', color: '#111827', fontWeight: '800' }}>Biểu Đồ Lịch Phân Công Hướng Dẫn Viên (Tháng {month}/{year})</h3>
                    <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>Trực quan hóa lịch trình thực tế để tránh xếp trùng lặp</p>
                </div>
                <div style={{ display: 'flex', gap: '12px', fontSize: '12px', fontWeight: '600' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><div style={{ width: '12px', height: '12px', background: '#3b82f6', borderRadius: '3px' }}></div> Tour Cố định</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><div style={{ width: '12px', height: '12px', background: '#10b981', borderRadius: '3px' }}></div> Thiết kế riêng</div>
                </div>
            </div>
            <div style={{ overflowX: 'auto', padding: '24px' }}>
                <div style={{ minWidth: `${200 + daysInMonth * 28}px` }}>
                    <div style={{ display: 'flex', borderBottom: '2px solid #e2e8f0', paddingBottom: '10px', marginBottom: '10px' }}>
                        <div style={{ width: '200px', flexShrink: 0, fontWeight: '700', color: '#475569', fontSize: '14px' }}>Hướng dẫn viên</div>
                        <div style={{ display: 'flex', flex: 1, minWidth: `${daysInMonth * 28}px` }}>
                            {daysArray.map(d => (
                                <div key={d} style={{ flex: 1, textAlign: 'center', fontSize: '12px', fontWeight: '600', color: '#94a3b8' }}>{d}</div>
                            ))}
                        </div>
                    </div>
                    {guides.map(guide => {
                        const tasks = getGuideTasks(guide.user_id);
                        return (
                            <div key={guide.user_id} style={{ display: 'flex', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
                                <div style={{ width: '200px', flexShrink: 0, fontSize: '14px', fontWeight: '600', color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'flex', alignItems: 'center', gap: '8px' }} title={guide.full_name}>
                                    <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', color: '#64748b' }}>
                                        {guide.full_name.charAt(0)}
                                    </div>
                                    {guide.full_name}
                                </div>
                                <div style={{ display: 'flex', flex: 1, minWidth: `${daysInMonth * 28}px`, position: 'relative', height: '32px', background: '#f8fafc', borderRadius: '6px', border: '1px solid #f1f5f9' }}>
                                {tasks.map(task => {
                                    const tStart = new Date(task.departure_date);
                                    const tEnd = new Date(task.return_date);
                                    
                                    let startDay = 1;
                                    if (tStart.getFullYear() === year && tStart.getMonth() + 1 === month) {
                                        startDay = tStart.getDate();
                                    }
                                    
                                    let endDay = daysInMonth;
                                    if (tEnd.getFullYear() === year && tEnd.getMonth() + 1 === month) {
                                        endDay = tEnd.getDate();
                                    }

                                    const leftPercent = ((startDay - 1) / daysInMonth) * 100;
                                    const widthPercent = ((endDay - startDay + 1) / daysInMonth) * 100;

                                    return (
                                        <div key={task.departure_id} title={`${task.tour_name} (${task.departure_date} -> ${task.return_date})`} style={{
                                            position: 'absolute',
                                            left: `${leftPercent}%`,
                                            width: `${widthPercent}%`,
                                            height: '100%',
                                            background: task.is_custom ? '#10b981' : '#3b82f6',
                                            borderRadius: '6px',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            fontSize: '11px',
                                            color: '#fff',
                                            fontWeight: '700',
                                            boxShadow: '0 2px 6px rgba(0,0,0,0.1)',
                                            overflow: 'hidden',
                                            whiteSpace: 'nowrap',
                                            cursor: 'help',
                                            padding: '0 4px',
                                            textOverflow: 'ellipsis'
                                        }}>
                                            {task.tour_name.substring(0, 15)}{task.tour_name.length > 15 ? '...' : ''}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    );
                })}
                </div>
            </div>
        </div>
    );
};

const DriverTimelineCalendar = ({ drivers, driverSchedules, selectedMonth, currentYear }) => {
    let year, month;
    if (selectedMonth === 'all' || !selectedMonth) {
        year = currentYear || new Date().getFullYear();
        month = new Date().getMonth() + 1;
    } else {
        const parts = selectedMonth.split('-');
        year = Number(parts[0]) || currentYear || new Date().getFullYear();
        month = Number(parts[1]) || (new Date().getMonth() + 1);
    }

    const daysInMonth = new Date(year, month, 0).getDate();
    const daysArray = Array.from({ length: daysInMonth }, (_, i) => i + 1);

    const monthStart = new Date(year, month - 1, 1).getTime();
    const monthEnd = new Date(year, month, 0, 23, 59, 59).getTime();

    const getDriverTasks = (driverId) => {
        return (driverSchedules || []).filter(sch => {
            if (Number(sch.driver_id) !== Number(driverId)) return false;
            const dStart = new Date(sch.departure_date).getTime();
            const dEnd = new Date(sch.return_date).getTime();
            return (dStart <= monthEnd && dEnd >= monthStart);
        });
    };

    if (!drivers || drivers.length === 0) return null;

    return (
        <div style={{ marginTop: '24px', background: '#fff', borderRadius: '24px', boxShadow: '0 4px 20px rgba(0,0,0,0.03)', border: '1px solid #f3f4f6', overflow: 'hidden' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #f3f4f6', background: '#f0fdf4', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                    <h3 style={{ margin: 0, fontSize: '18px', color: '#14532d', fontWeight: '800' }}>Biểu Đồ Lịch Phân Công Tài Xế (Tháng {month}/{year})</h3>
                    <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#166534' }}>Theo dõi lịch chạy và đảm bảo tài xế rảnh trong vòng 2 ngày giữa các tour</p>
                </div>
                <div style={{ display: 'flex', gap: '12px', fontSize: '12px', fontWeight: '600' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}><div style={{ width: '12px', height: '12px', background: '#10b981', borderRadius: '3px' }}></div> Chuyến xe khởi hành</div>
                </div>
            </div>
            <div style={{ overflowX: 'auto', padding: '24px' }}>
                <div style={{ minWidth: `${200 + daysInMonth * 28}px` }}>
                    <div style={{ display: 'flex', borderBottom: '2px solid #e2e8f0', paddingBottom: '10px', marginBottom: '10px' }}>
                        <div style={{ width: '200px', flexShrink: 0, fontWeight: '700', color: '#475569', fontSize: '14px' }}>Tài xế</div>
                        <div style={{ display: 'flex', flex: 1, minWidth: `${daysInMonth * 28}px` }}>
                            {daysArray.map(d => (
                                <div key={d} style={{ flex: 1, textAlign: 'center', fontSize: '12px', fontWeight: '600', color: '#94a3b8' }}>{d}</div>
                            ))}
                        </div>
                    </div>
                    {drivers.map(driver => {
                        const tasks = getDriverTasks(driver.user_id);
                        return (
                            <div key={driver.user_id} style={{ display: 'flex', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #f1f5f9' }}>
                                <div style={{ width: '200px', flexShrink: 0, fontSize: '14px', fontWeight: '600', color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', display: 'flex', alignItems: 'center', gap: '8px' }} title={driver.full_name}>
                                    <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', color: '#15803d', fontWeight: 'bold' }}>
                                        🚌
                                    </div>
                                    {driver.full_name}
                                </div>
                                <div style={{ display: 'flex', flex: 1, minWidth: `${daysInMonth * 28}px`, position: 'relative', height: '32px', background: '#f8fafc', borderRadius: '6px', border: '1px solid #f1f5f9' }}>
                                {tasks.map(task => {
                                    const tStart = new Date(task.departure_date);
                                    const tEnd = new Date(task.return_date);
                                    
                                    let startDay = 1;
                                    if (tStart.getFullYear() === year && tStart.getMonth() + 1 === month) {
                                        startDay = tStart.getDate();
                                    }
                                    
                                    let endDay = daysInMonth;
                                    if (tEnd.getFullYear() === year && tEnd.getMonth() + 1 === month) {
                                        endDay = tEnd.getDate();
                                    }

                                    const leftPercent = ((startDay - 1) / daysInMonth) * 100;
                                    const widthPercent = ((endDay - startDay + 1) / daysInMonth) * 100;

                                    return (
                                        <div key={task.departure_id} title={`${task.tour_name} (Xe: ${task.vehicle_number || 'Chưa gán'}) (${task.departure_date} -> ${task.return_date})`} style={{
                                            position: 'absolute',
                                            left: `${leftPercent}%`,
                                            width: `${widthPercent}%`,
                                            height: '100%',
                                            background: '#10b981',
                                            borderRadius: '6px',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            fontSize: '11px',
                                            color: '#fff',
                                            fontWeight: '700',
                                            boxShadow: '0 2px 6px rgba(0,0,0,0.1)',
                                            overflow: 'hidden',
                                            whiteSpace: 'nowrap',
                                            cursor: 'help',
                                            padding: '0 4px',
                                            textOverflow: 'ellipsis'
                                        }}>
                                            {task.vehicle_number ? `${task.vehicle_number} - ` : ''}{task.tour_name.substring(0, 12)}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    );
                })}
                </div>
            </div>
        </div>
    );
};

const MasterOperationalTimeline = ({ guideSchedules, selectedMonth, setSelectedMonth, currentYear, onYearChange, tours = [], activeTourTab = 'fixed', uniqueDestinations = [], selectedDestination = 'all', setSelectedDestination, getCustomTourMeta }) => {
    const monthsArray = Array.from({ length: 12 }, (_, i) => i + 1);
    const [isCustomYearInput, setIsCustomYearInput] = useState(false);
    const [customYearValue, setCustomYearValue] = useState(String(currentYear));

    // Dynamic available years list
    const yearSet = new Set([new Date().getFullYear(), currentYear]);
    if (guideSchedules) {
        guideSchedules.forEach(sch => {
            if (sch.departure_date) {
                const y = new Date(sch.departure_date).getFullYear();
                if (y >= 2000 && y <= 2100) yearSet.add(y);
            }
        });
    }
    const thisYear = new Date().getFullYear();
    for (let offset = -2; offset <= 5; offset++) {
        yearSet.add(thisYear + offset);
    }
    const availableYears = Array.from(yearSet).sort((a, b) => a - b);

    const handleApplyCustomYear = () => {
        const parsed = parseInt(customYearValue, 10);
        if (Number.isNaN(parsed) || parsed < 2000 || parsed > 2100) {
            alert('Vui lòng nhập năm hợp lệ từ 2000 đến 2100!');
            return;
        }
        onYearChange && onYearChange(parsed);
        setIsCustomYearInput(false);
    };

    const activeTourIds = new Set(
        tours
            .filter(t => activeTourTab === 'custom' ? t.is_custom === 1 : (!t.is_custom || t.is_custom === 0))
            .map(t => Number(t.tour_id))
    );

    const checkDateInMonth = (dateStr, targetMonth, targetYear = currentYear) => {
        if (!dateStr) return false;
        if (dateStr instanceof Date) {
            return dateStr.getFullYear() === Number(targetYear) && (dateStr.getMonth() + 1) === Number(targetMonth);
        }
        const parts = String(dateStr).split('T')[0].split('-');
        if (parts.length >= 2 && parts[0].length === 4) {
            return Number(parts[0]) === Number(targetYear) && Number(parts[1]) === Number(targetMonth);
        }
        const d = new Date(dateStr);
        if (!isNaN(d.getTime())) {
            return d.getFullYear() === Number(targetYear) && (d.getMonth() + 1) === Number(targetMonth);
        }
        return false;
    };

    // Tính số tour/lịch trình thực tế cho từng tháng từ CSDL (chỉ đếm tour Active/Approved trong tab hiện tại)
    const getMonthCount = (m) => {
        if (!guideSchedules) return 0;
        return guideSchedules.filter(sch => {
            if (!sch.departure_date) return false;
            if (sch.tour_id && !activeTourIds.has(Number(sch.tour_id))) return false;
            return checkDateInMonth(sch.departure_date, m, currentYear);
        }).length;
    };

    const totalToursInYear = guideSchedules ? guideSchedules.filter(sch => {
        if (!sch.departure_date) return false;
        if (sch.tour_id && !activeTourIds.has(Number(sch.tour_id))) return false;
        const parts = String(sch.departure_date).split('T')[0].split('-');
        return Number(parts[0]) === Number(currentYear);
    }).length : 0;

    const yearCounts = {};
    availableYears.forEach(y => {
        yearCounts[y] = guideSchedules ? guideSchedules.filter(sch => {
            if (!sch.departure_date) return false;
            if (sch.tour_id && !activeTourIds.has(Number(sch.tour_id))) return false;
            const parts = String(sch.departure_date).split('T')[0].split('-');
            return Number(parts[0]) === Number(y);
        }).length : 0;
    });

    const customPendingByYear = {};
    const customPendingByMonthInCurrentYear = {};
    if (activeTourTab === 'custom' && typeof getCustomTourMeta === 'function') {
        tours
            .filter(t => t.is_custom === 1 || t.is_custom === true)
            .forEach(t => {
                const meta = getCustomTourMeta(t);
                if (meta.isPastOrDone || meta.staffReady || !meta.depDateStr) return;
                const [yStr, mStr] = meta.depDateStr.split('-');
                const y = Number(yStr);
                const m = Number(mStr);
                if (!Number.isNaN(y)) {
                    customPendingByYear[y] = (customPendingByYear[y] || 0) + 1;
                    if (y === Number(currentYear) && !Number.isNaN(m)) {
                        customPendingByMonthInCurrentYear[m] = (customPendingByMonthInCurrentYear[m] || 0) + 1;
                    }
                }
            });
    }
    const otherYearsWithPending = Object.entries(customPendingByYear)
        .filter(([y, cnt]) => Number(y) !== Number(currentYear) && cnt > 0)
        .sort(([a], [b]) => Number(a) - Number(b));

    return (
        <div style={{
            background: '#ffffff',
            borderRadius: '20px',
            border: '1px solid #e2e8f0',
            padding: '20px 24px',
            marginBottom: '24px',
            boxShadow: '0 4px 20px rgba(0,0,0,0.03)'
        }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '2px solid #f1f5f9', paddingBottom: '12px', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                        <h3 style={{ margin: 0, fontSize: '18px', color: '#0f172a', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            📅 QUẢN LÝ LỊCH VẬN HÀNH 12 THÁNG
                        </h3>
                        {isCustomYearInput ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: '#eff6ff', border: '2px solid #3b82f6', borderRadius: '10px', padding: '4px 8px' }}>
                                <input
                                    type="number"
                                    min={2000}
                                    max={2100}
                                    value={customYearValue}
                                    onChange={(e) => setCustomYearValue(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') handleApplyCustomYear();
                                        if (e.key === 'Escape') setIsCustomYearInput(false);
                                    }}
                                    autoFocus
                                    placeholder="VD: 2030"
                                    style={{
                                        width: '82px',
                                        padding: '4px 8px',
                                        fontSize: '14px',
                                        fontWeight: '700',
                                        color: '#1e3a8a',
                                        border: '1px solid #93c5fd',
                                        borderRadius: '6px',
                                        outline: 'none',
                                        background: '#fff'
                                    }}
                                />
                                <button
                                    type="button"
                                    onClick={handleApplyCustomYear}
                                    style={{ padding: '4px 10px', background: '#2563eb', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
                                >
                                    Chọn
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setIsCustomYearInput(false)}
                                    style={{ padding: '4px 8px', background: '#e2e8f0', color: '#475569', border: 'none', borderRadius: '6px', fontSize: '13px', fontWeight: '700', cursor: 'pointer' }}
                                    title="Hủy"
                                >
                                    ✕
                                </button>
                            </div>
                        ) : (
                            <select
                                value={currentYear}
                                onChange={(e) => {
                                    if (e.target.value === '__custom__') {
                                        setCustomYearValue(String(currentYear));
                                        setIsCustomYearInput(true);
                                    } else {
                                        onYearChange && onYearChange(Number(e.target.value));
                                    }
                                }}
                                style={{
                                    padding: '6px 14px',
                                    fontSize: '15px',
                                    fontWeight: '800',
                                    color: '#1e3a8a',
                                    background: '#eff6ff',
                                    border: '2px solid #3b82f6',
                                    borderRadius: '10px',
                                    cursor: 'pointer',
                                    outline: 'none',
                                    boxShadow: '0 2px 6px rgba(59, 130, 246, 0.15)'
                                }}
                            >
                                {availableYears.map(y => (
                                    <option key={y} value={y}>
                                        Năm {y}{yearCounts[y] > 0 ? ` (${yearCounts[y]} đợt)` : ''}
                                    </option>
                                ))}
                                <option value="__custom__">✏️ Nhập năm khác...</option>
                            </select>
                        )}
                        <select
                            value={selectedDestination}
                            onChange={(e) => setSelectedDestination && setSelectedDestination(e.target.value)}
                            style={{
                                padding: '6px 14px',
                                fontSize: '15px',
                                fontWeight: '800',
                                color: '#1e3a8a',
                                background: '#f8fafc',
                                border: '2px solid #cbd5e1',
                                borderRadius: '10px',
                                cursor: 'pointer',
                                outline: 'none'
                            }}
                        >
                            <option value="all">Tất cả tỉnh thành</option>
                            {uniqueDestinations.map(d => (
                                <option key={d} value={d}>{d}</option>
                            ))}
                        </select>
                    </div>
                    <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                        Chọn Tháng để xem danh sách tour di chuyển được gắn trực tiếp vào khu vực từng tháng.
                    </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {otherYearsWithPending.map(([y, cnt]) => (
                        <button
                            key={y}
                            type="button"
                            onClick={() => {
                                if (onYearChange) onYearChange(Number(y));
                                setSelectedMonth('all');
                            }}
                            style={{
                                background: '#fef3c7',
                                padding: '6px 12px',
                                borderRadius: '20px',
                                fontSize: '12px',
                                fontWeight: '700',
                                color: '#b45309',
                                border: '1px solid #fcd34d',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px'
                            }}
                            title={`Chuyển sang Năm ${y} để xem ${cnt} tour riêng chờ phân công`}
                        >
                            ⚠️ Năm {y} có {cnt} tour chờ phân công → Xem
                        </button>
                    ))}
                    <div style={{ background: '#f0f9ff', padding: '6px 14px', borderRadius: '20px', fontSize: '12px', fontWeight: '700', color: '#0284c7', border: '1px solid #bae6fd' }}>
                        🚀 Tổng số đợt khởi hành năm {currentYear}: {totalToursInYear} đợt
                    </div>
                </div>
            </div>

            {/* THANH 12 THÁNG TRONG NĂM VỚI THỐNG KÊ TOUR THỰC TẾ */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(95px, 1fr))', gap: '8px', overflowX: 'auto' }}>
                
                {/* TAB TẤT CẢ */}
                <button
                    onClick={() => setSelectedMonth('all')}
                    style={{
                        padding: '10px 6px',
                        border: selectedMonth === 'all' ? 'none' : '1px solid #cbd5e1',
                        borderRadius: '12px',
                        background: selectedMonth === 'all' ? 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)' : '#ffffff',
                        color: selectedMonth === 'all' ? '#ffffff' : '#475569',
                        fontWeight: '800',
                        fontSize: '12px',
                        cursor: 'pointer',
                        boxShadow: selectedMonth === 'all' ? '0 4px 12px rgba(15, 23, 42, 0.25)' : 'none',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '4px',
                        transition: 'all 0.2s ease'
                    }}
                >
                    <span>📅 Tất cả</span>
                    <span style={{
                        background: selectedMonth === 'all' ? 'rgba(255,255,255,0.25)' : '#f1f5f9',
                        color: selectedMonth === 'all' ? '#ffffff' : '#0284c7',
                        padding: '2px 6px',
                        borderRadius: '8px',
                        fontSize: '11px',
                        fontWeight: '800'
                    }}>
                        {totalToursInYear} đợt
                    </span>
                </button>

                {/* TAB THÁNG 1 ĐẾN THÁNG 12 */}
                {monthsArray.map(m => {
                    const count = getMonthCount(m);
                    const monthKey = `${currentYear}-${String(m).padStart(2, '0')}`;
                    const isSelected = selectedMonth === monthKey;
                    const hasTours = count > 0;
                    const pendingInMonth = customPendingByMonthInCurrentYear[m] || 0;

                    return (
                        <button
                            key={m}
                            onClick={() => setSelectedMonth(monthKey)}
                            style={{
                                padding: '10px 6px',
                                border: isSelected ? 'none' : (pendingInMonth > 0 ? '1.5px solid #f59e0b' : (hasTours ? '1px solid #93c5fd' : '1px solid #e2e8f0')),
                                borderRadius: '12px',
                                background: isSelected 
                                    ? 'linear-gradient(135deg, #1e3a8a 0%, #0284c7 100%)' 
                                    : (pendingInMonth > 0 ? '#fffbeb' : (hasTours ? '#f0f9ff' : '#ffffff')),
                                color: isSelected ? '#ffffff' : (pendingInMonth > 0 ? '#b45309' : (hasTours ? '#0369a1' : '#64748b')),
                                fontWeight: isSelected || hasTours ? '800' : '600',
                                fontSize: '12px',
                                cursor: 'pointer',
                                boxShadow: isSelected ? '0 4px 12px rgba(2, 132, 199, 0.3)' : 'none',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                gap: '4px',
                                transition: 'all 0.2s ease',
                                opacity: !hasTours && !isSelected ? 0.75 : 1,
                                position: 'relative'
                            }}
                        >
                            {pendingInMonth > 0 && (
                                <span
                                    title={`${pendingInMonth} tour chờ phân công`}
                                    style={{ position: 'absolute', top: '6px', right: '6px', width: '8px', height: '8px', borderRadius: '50%', background: '#f59e0b' }}
                                />
                            )}
                            <span>Tháng {m}</span>
                            <span style={{
                                background: isSelected 
                                    ? 'rgba(255,255,255,0.25)' 
                                    : (hasTours ? '#0284c7' : '#e2e8f0'),
                                color: isSelected 
                                    ? '#ffffff' 
                                    : (hasTours ? '#ffffff' : '#64748b'),
                                padding: '2px 6px',
                                borderRadius: '8px',
                                fontSize: '11px',
                                fontWeight: '800'
                            }}>
                                {count} đợt
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
};

const VIETNAM_POPULAR_DESTINATIONS = [
    // Miền Bắc
    "Hà Nội", "Hải Phòng", "Quảng Ninh", "Hạ Long", "Ninh Bình", "Lào Cai", "Sa Pa", "Hà Giang", "Cao Bằng", "Mai Châu", "Mộc Châu",
    // Miền Trung & Tây Nguyên
    "Đà Nẵng", "Huế", "Quảng Bình", "Hội An", "Quy Nhơn", "Bình Định", "Phú Yên", "Nha Trang", "Khánh Hòa", "Phan Thiết", "Bình Thuận", "Đà Lạt", "Lâm Đồng", "Đắk Lắk", "Buôn Ma Thuột", "Gia Lai", "Pleiku", "Kon Tum", "Măng Đen",
    // Miền Nam & Miền Tây
    "TP. Hồ Chí Minh", "Vũng Tàu", "Bà Rịa - Vũng Tàu", "Tây Ninh", "Cần Thơ", "Phú Quốc", "Kiên Giang", "Đồng Tháp", "Sa Đéc", "An Giang", "Châu Đốc", "Tiền Giang", "Mỹ Tho", "Bến Tre", "Cà Mau", "Bạc Liêu", "Sóc Trăng"
];

const TourOperationalManager = ({ setActiveTab, setNotificationDepartureId } = {}) => {
    const [tours, setTours] = useState([]);
    const [dbDestinations, setDbDestinations] = useState([]);
    const [selectedDestination, setSelectedDestination] = useState('all');
    const [selectedTour, setSelectedTour] = useState(null);
    const [loading, setLoading] = useState(false);
    
    // Core states needed for Departures
    const [departures, setDepartures] = useState([]);
    const [guides, setGuides] = useState([]);
    const [drivers, setDrivers] = useState([]);
    const [driverSchedules, setDriverSchedules] = useState([]);
    const [fleetVehicles, setFleetVehicles] = useState([]);

    // Hidden states needed to preserve Tour Designer data when saving
    const [itineraryDays, setItineraryDays] = useState([]);
    const [markupPercent, setMarkupPercent] = useState(20);
    const [baseCost, setBaseCost] = useState(0);
    const [basePrice, setBasePrice] = useState(0);
    const [activeTourTab, setActiveTourTab] = useState('fixed'); // 'fixed' | 'custom'
    const [customSearchTerm, setCustomSearchTerm] = useState('');
    const [customStaffFilter, setCustomStaffFilter] = useState('all'); // 'all' | 'needs_staff' | 'ready' | 'past'
    const [addDepartureModalMonth, setAddDepartureModalMonth] = useState(null);
    const [modalSearchTerm, setModalSearchTerm] = useState('');
    const [modalDestinationFilter, setModalDestinationFilter] = useState('all');
    const [modalStatusFilter, setModalStatusFilter] = useState('all'); // 'all' | 'needs_schedule' | 'has_schedule'
    const _currentDate = new Date();
    const _currentMonthStr = `${_currentDate.getFullYear()}-${String(_currentDate.getMonth() + 1).padStart(2, '0')}`;
    const [selectedMonth, setSelectedMonth] = useState(_currentMonthStr); // default to current month instead of 'all'

    const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
    const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
    const minFixedDepDateStr = (() => {
        const [y, m, d] = todayStr.split('-').map(Number);
        const dt = new Date(Date.UTC(y, m - 1, d));
        dt.setUTCDate(dt.getUTCDate() + 45);
        return dt.toISOString().split('T')[0];
    })();

    const handleYearChange = (newYear) => {
        setCurrentYear(newYear);
        if (selectedMonth && selectedMonth !== 'all') {
            const monthNum = selectedMonth.split('-')[1] || '01';
            setSelectedMonth(`${newYear}-${monthNum}`);
        }
    };

    useEffect(() => {
        fetchInitialData();
        fetchGuideSchedules();
        fetchDriverSchedules();
        fetchFleetVehicles();
    }, []);

    useRealtime(['realtime:tour', 'realtime:booking', 'realtime:fleet', 'realtime:request'], () => {
        fetchInitialData();
        fetchGuideSchedules();
        fetchDriverSchedules();
        fetchFleetVehicles();
    });

    const fetchInitialData = async () => {
        try {
            const token = localStorage.getItem('token');
            const headers = { Authorization: `Bearer ${token}` };

            // 1-3. Fetch Tours, Employees & Destinations in parallel
            const [resToursRes, resEmployeesRes, resDestRes] = await Promise.allSettled([
                axios.get('http://localhost:5000/api/tours/staff/tours', { headers }),
                axios.get('http://localhost:5000/api/hr/employees', { headers }),
                axios.get('http://localhost:5000/api/destinations')
            ]);

            if (resToursRes.status === 'fulfilled' && resToursRes.value.data?.success) {
                const opsTours = (resToursRes.value.data.data || []).filter(t =>
                    (t.status === 'Approved' || t.status === 'Active') &&
                    (!t.is_custom || Number(t.custom_is_paid) === 1 || t.custom_is_paid === true)
                );
                setTours(opsTours);
            }

            if (resEmployeesRes.status === 'fulfilled' && resEmployeesRes.value.data?.success) {
                const empData = resEmployeesRes.value.data.data || [];
                const guideList = empData.filter(e =>
                    (e.role_id === 5 || e.role_name === 'Tour Guide' || e.role_name?.toLowerCase().includes('guide')) &&
                    e.status === 'Active'
                );
                setGuides(guideList);

                const driverList = empData.filter(e =>
                    (e.role_id === 8 || e.role_name === 'Driver' || e.role_name === 'Tài xế' || e.role_name?.toLowerCase().includes('driver')) &&
                    e.status === 'Active'
                );
                setDrivers(driverList);
            }

            if (resDestRes.status === 'fulfilled' && resDestRes.value.data?.success && Array.isArray(resDestRes.value.data.data)) {
                setDbDestinations(resDestRes.value.data.data.map(d => d.destination_name).filter(Boolean));
            } else if (resDestRes.status === 'rejected') {
                console.warn('Không thể tải bảng destinations từ server', resDestRes.reason);
            }
        } catch (error) { 
            console.error('Error fetching initial data', error); 
        }
    };

    const handleSelectTour = async (tour) => {
        setLoading(true);
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get(`http://localhost:5000/api/tours/admin/${tour.tour_id}`, {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (res.data.success) {
                const d = res.data.data;
                setSelectedTour(d);

                let parsedTourDesign = null;
                if (d?.design_data) {
                    if (typeof d.design_data === 'string') {
                        try { parsedTourDesign = JSON.parse(d.design_data); } catch(e) {}
                    } else {
                        parsedTourDesign = d.design_data;
                    }
                }
                const tourTransport = parsedTourDesign?.costConfig?.selectedTransport || parsedTourDesign?.selectedTransport || null;
                const tourReqServiceId = tourTransport?.service_id ? Number(tourTransport.service_id) : null;
                const tourTransportName = tourTransport?.service_name || tourTransport?.name || '';
                const tourIsFlight = Boolean(
                    tourTransport?.service_type === 'Vé máy bay' ||
                    tourTransport?.vehicle_detail_type?.toLowerCase().includes('máy bay') ||
                    tourTransportName.toLowerCase().includes('máy bay') ||
                    tourTransportName.toLowerCase().includes('hàng không') ||
                    tourReqServiceId === 1 ||
                    tourReqServiceId === 2
                );

                const loadedDepartures = (d.departures || []).map(dep => {
                    let origM = null;
                    if (dep.departure_date) {
                        origM = new Date(dep.departure_date).getMonth() + 1;
                    }
                    return {
                        ...dep,
                        _originalMonth: origM,
                        guide_id: (d.is_custom && d.custom_needs_guide === false)
                            ? null
                            : ((dep.guide_id && guides.some(g => g.user_id === Number(dep.guide_id))) ? Number(dep.guide_id) : null),
                        driver_id: tourIsFlight ? null : ((dep.driver_id && drivers.some(drv => drv.user_id === Number(dep.driver_id))) ? Number(dep.driver_id) : null),
                        vehicle_number: tourIsFlight ? '' : (dep.vehicle_number || ''),
                        original_max_slots: dep.max_slots,
                        original_available_slots: dep.available_slots,
                        original_departure_date: dep.departure_date || '',
                        original_return_date: dep.return_date || '',
                        original_guide_id: (d.is_custom && d.custom_needs_guide === false)
                            ? null
                            : ((dep.guide_id && guides.some(g => g.user_id === Number(dep.guide_id))) ? Number(dep.guide_id) : null),
                        original_driver_id: tourIsFlight ? null : ((dep.driver_id && drivers.some(drv => drv.user_id === Number(dep.driver_id))) ? Number(dep.driver_id) : null),
                        original_vehicle_number: tourIsFlight ? '' : (dep.vehicle_number || '')
                    };
                });

                setDepartures(loadedDepartures);
                
                // Preserve existing design configuration
                setItineraryDays(d.itineraryDays || []);
                setMarkupPercent(d.markup_percent || 20);
                setBaseCost(d.base_cost || 0);
                setBasePrice(d.base_price || 0);
            }
        } catch (e) { 
            alert("Lỗi tải thông tin tour!"); 
        } finally { 
            setLoading(false); 
        }
    };

    const [guideSchedules, setGuideSchedules] = useState([]);
    const fetchGuideSchedules = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get('http://localhost:5000/api/tours/admin/guide-schedule', {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.data.success) {
                setGuideSchedules(res.data.data || []);
            }
        } catch (error) {
            console.error('Lỗi lấy lịch chạy HDV', error);
        }
    };

    const fetchDriverSchedules = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get('http://localhost:5000/api/driver/work?driver_id=all', {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.data.success) {
                setDriverSchedules(res.data.data || []);
            }
        } catch (error) {
            console.error('Lỗi lấy lịch chạy Tài xế', error);
        }
    };

    const fetchFleetVehicles = async () => {
        try {
            const token = localStorage.getItem('token');
            const res = await axios.get('http://localhost:5000/api/tours/fleet/vehicles', {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.data && res.data.success) {
                setFleetVehicles(res.data.data || []);
            }
        } catch (error) {
            console.error('Lỗi lấy danh sách đội xe', error);
        }
    };

    const formatMoney = (val) => Number(val || 0).toLocaleString('vi-VN') + ' ₫';

    const parseDateToMs = (dStr) => {
        if (!dStr) return null;
        const parts = String(dStr).split('T')[0].split('-');
        if (parts.length < 3) return null;
        return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])).getTime();
    };

    const handleSaveDepartures = async () => {
        if (!selectedTour) return;

        // Kiểm tra tour có phải là di chuyển bằng máy bay
        let parsedDesign = null;
        if (selectedTour?.design_data) {
            if (typeof selectedTour.design_data === 'string') {
                try { parsedDesign = JSON.parse(selectedTour.design_data); } catch(e) {}
            } else {
                parsedDesign = selectedTour.design_data;
            }
        }
        const selectedTransportObj = parsedDesign?.costConfig?.selectedTransport || parsedDesign?.selectedTransport || null;
        const reqServiceId = selectedTransportObj?.service_id ? Number(selectedTransportObj.service_id) : null;
        const transportName = selectedTransportObj?.service_name || selectedTransportObj?.name || '';
        const isFlightTour = Boolean(
            selectedTransportObj?.service_type === 'Vé máy bay' ||
            selectedTransportObj?.vehicle_detail_type?.toLowerCase().includes('máy bay') ||
            transportName.toLowerCase().includes('máy bay') ||
            transportName.toLowerCase().includes('hàng không') ||
            reqServiceId === 1 ||
            reqServiceId === 2
        );

        // Lấy tất cả lịch trình của CÁC tour khác để kiểm tra trùng lịch / khoảng nghỉ
        const otherSchedules = guideSchedules ? guideSchedules.filter(sch => sch.tour_id !== selectedTour.tour_id) : [];

        // THIẾT LẬP: Số tour tối đa 1 HDV có thể nhận trong 1 tháng
        const MAX_TOURS_PER_MONTH = 4;

        for (let i = 0; i < departures.length; i++) {
            const dep = departures[i];
            const isCustomTourItem = activeTourTab === 'custom' || Boolean(selectedTour?.is_custom);
            const isPastTour = (!isCustomTourItem && dep.status === 'Closed') || dep.status === 'Completed' || (dep.return_date && dep.return_date < todayStr) || (dep.departure_date && dep.departure_date < todayStr);

            const depD = dep.departure_date ? new Date(dep.departure_date) : null;
            const depMonthNum = depD ? depD.getMonth() + 1 : null;
            const depYearNum = depD ? depD.getFullYear() : null;
            const depLabel = depD ? `Đợt ngày ${formatDateStr(dep.departure_date)} (Tháng ${depMonthNum}/${depYearNum})` : `Đợt #${i + 1}`;

            if (!dep.departure_date) {
                alert(`⚠️ Đợt #${i + 1}: Vui lòng chọn Ngày khởi hành!`);
                return;
            }
            const isFixedTour = activeTourTab !== 'custom' && !selectedTour?.is_custom;
            if (!dep.departure_id) {
                if (isFixedTour && dep.departure_date < minFixedDepDateStr) {
                    alert(`⚠️ ${depLabel}: Tour cố định phải mở lịch trình bán trước ít nhất 45 ngày (từ ${formatDateStr(minFixedDepDateStr)} trở đi) để có thời gian bán vé trước khi đóng booking T-30.`);
                    return;
                }
                if (dep.departure_date < todayStr) {
                    alert(`⚠️ ${depLabel}: Ngày khởi hành không được ở quá khứ! Vui lòng chọn từ ngày hôm nay (${formatDateStr(todayStr)}) trở đi.`);
                    return;
                }
            }
            if (dep.return_date && dep.return_date < dep.departure_date) {
                alert(`⚠️ ${depLabel}: Ngày về (${formatDateStr(dep.return_date)}) không được trước Ngày khởi hành!`);
                return;
            }
            if (!dep.max_slots || dep.max_slots <= 0) {
                alert(`⚠️ ${depLabel}: Số lượng khách tối đa phải lớn hơn 0!`);
                return;
            }
            if (dep.departure_id && dep.original_max_slots !== undefined && dep.original_available_slots !== undefined) {
                const bSlots = dep.original_max_slots - dep.original_available_slots;
                if (dep.max_slots < bSlots) {
                    alert(`⚠️ ${depLabel}: Không thể đặt tổng số chỗ nhỏ hơn số lượng khách đã đặt (${bSlots} khách)!`);
                    return;
                }
            }

            // NẾU LÀ TOUR QUÁ KHỨ HOẶC ĐÃ KHÓA (CLOSED/COMPLETED): BỎ QUA KIỂM TRA ĐIỀU PHỐI (HDV, TÀI XẾ, XE)
            if (isPastTour) {
                continue;
            }

            // Chỉ kiểm tra trùng lịch / khoảng nghỉ cho đợt mới tạo hoặc đợt vừa được chỉnh sửa
            const isGuideChanged = !dep.departure_id ||
                String(dep.guide_id || '') !== String(dep.original_guide_id || '') ||
                String(dep.departure_date || '') !== String(dep.original_departure_date || '') ||
                String(dep.return_date || '') !== String(dep.original_return_date || '');

            const isDriverChanged = !dep.departure_id ||
                String(dep.driver_id || '') !== String(dep.original_driver_id || '') ||
                String(dep.vehicle_number || '') !== String(dep.original_vehicle_number || '') ||
                String(dep.departure_date || '') !== String(dep.original_departure_date || '') ||
                String(dep.return_date || '') !== String(dep.original_return_date || '');

            // KIỂM TRA RÀNG BUỘC HƯỚNG DẪN VIÊN
            if (dep.guide_id && isGuideChanged) {
                const assignedGuideId = Number(dep.guide_id);
                const guideName = guides.find(g => g.user_id === assignedGuideId)?.full_name || 'HDV';
                
                const depStart = new Date(dep.departure_date).getTime();
                const depEnd = new Date(dep.return_date).getTime();
                const depMonth = depD.getMonth();
                const depYear = depD.getFullYear();
                
                const guideOtherSchs = otherSchedules.filter(s => s.guide_id === assignedGuideId && s.departure_date && s.return_date);
                const guideSameTourSchs = departures.filter((d, idx) => idx !== i && Number(d.guide_id) === assignedGuideId && d.departure_date && d.return_date);
                
                const allToCheck = [
                    ...guideOtherSchs.map(s => ({
                        tour_name: s.tour_name || 'Tour khác',
                        start: new Date(s.departure_date).getTime(),
                        end: new Date(s.return_date).getTime()
                    })),
                    ...guideSameTourSchs.map(d => ({
                        tour_name: 'một đợt khởi hành khác của tour này',
                        start: new Date(d.departure_date).getTime(),
                        end: new Date(d.return_date).getTime()
                    }))
                ];
                
                const ONE_DAY = 24 * 60 * 60 * 1000;

                for (const sch of allToCheck) {
                    if (depStart <= sch.end && depEnd >= sch.start) {
                        alert(`⚠️ ${depLabel}: Hướng dẫn viên ${guideName} đã bị trùng lịch với "${sch.tour_name}".\nVui lòng chọn HDV khác hoặc đổi ngày!`);
                        if (depYearNum && depMonthNum) setSelectedMonth(`${depYearNum}-${String(depMonthNum).padStart(2, '0')}`);
                        return;
                    }
                    
                    if (depEnd < sch.start) {
                        const gapDays = (sch.start - depEnd) / ONE_DAY;
                        if (gapDays < 2) {
                            alert(`⚠️ ${depLabel}: Hướng dẫn viên ${guideName} không đủ thời gian nghỉ ngơi trước khi chạy "${sch.tour_name}". (Cần nghỉ ít nhất 2 ngày)\nVui lòng xếp lại!`);
                            if (depYearNum && depMonthNum) setSelectedMonth(`${depYearNum}-${String(depMonthNum).padStart(2, '0')}`);
                            return;
                        }
                    } else if (depStart > sch.end) {
                        const gapDays = (depStart - sch.end) / ONE_DAY;
                        if (gapDays < 2) {
                            alert(`⚠️ ${depLabel}: Hướng dẫn viên ${guideName} không đủ thời gian nghỉ ngơi sau khi chạy "${sch.tour_name}". (Cần nghỉ ít nhất 2 ngày)\nVui lòng xếp lại!`);
                            if (depYearNum && depMonthNum) setSelectedMonth(`${depYearNum}-${String(depMonthNum).padStart(2, '0')}`);
                            return;
                        }
                    }
                }

                let toursInThisMonth = 1;
                for (const sch of allToCheck) {
                    const schMonth = new Date(sch.start).getMonth();
                    const schYear = new Date(sch.start).getFullYear();
                    if (schMonth === depMonth && schYear === depYear) {
                        toursInThisMonth++;
                    }
                }

                if (toursInThisMonth > MAX_TOURS_PER_MONTH) {
                    alert(`⚠️ ${depLabel}: Hướng dẫn viên ${guideName} đã vượt quá giới hạn nhận tour trong Tháng ${depMonth + 1}/${depYear} (Tối đa ${MAX_TOURS_PER_MONTH} tour/tháng).\nVui lòng phân công cho HDV khác!`);
                    if (depYearNum && depMonthNum) setSelectedMonth(`${depYearNum}-${String(depMonthNum).padStart(2, '0')}`);
                    return;
                }
            }

            // ĐỐI VỚI TOUR KHÔNG PHẢI MÁY BAY: KIỂM TRA TÀI XẾ & XE NỘI BỘ
            if (!isFlightTour && isDriverChanged) {
                // KIỂM TRA RÀNG BUỘC TÀI XẾ (Rảnh trong vòng 2 ngày)
                if (dep.driver_id) {
                    const assignedDriverId = Number(dep.driver_id);
                    const driverName = drivers.find(d => d.user_id === assignedDriverId)?.full_name || 'Tài xế';
                    
                    const depStart = new Date(dep.departure_date).getTime();
                    const depEnd = new Date(dep.return_date).getTime();
                    const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
                    
                    const otherDriverSchedules = driverSchedules ? driverSchedules.filter(sch => sch.tour_id !== selectedTour.tour_id || sch.departure_id !== dep.departure_id) : [];
                    const drvOtherSchs = otherDriverSchedules.filter(s => Number(s.driver_id) === assignedDriverId && s.departure_date && s.return_date);
                    const drvSameTourSchs = departures.filter((d, idx) => idx !== i && Number(d.driver_id) === assignedDriverId && d.departure_date && d.return_date);
                    
                    const allToCheck = [
                        ...drvOtherSchs.map(s => ({
                            tour_name: s.tour_name || 'Chuyến xe khác',
                            start: new Date(s.departure_date).getTime(),
                            end: new Date(s.return_date).getTime()
                        })),
                        ...drvSameTourSchs.map(d => ({
                            tour_name: 'một đợt khởi hành khác của tour này',
                            start: new Date(d.departure_date).getTime(),
                            end: new Date(d.return_date).getTime()
                        }))
                    ];
                    
                    for (const sch of allToCheck) {
                        if (depStart <= sch.end && depEnd >= sch.start) {
                            alert(`⚠️ ${depLabel}: Tài xế ${driverName} đã bị trùng lịch với "${sch.tour_name}".\nVui lòng chọn Tài xế rảnh!`);
                            if (depYearNum && depMonthNum) setSelectedMonth(`${depYearNum}-${String(depMonthNum).padStart(2, '0')}`);
                            return;
                        }
                        
                        if (depEnd < sch.start && (sch.start - depEnd) < TWO_DAYS_MS) {
                            const gapDays = Math.ceil((sch.start - depEnd) / (24 * 60 * 60 * 1000));
                            alert(`⚠️ ${depLabel}: Tài xế ${driverName} chỉ rảnh ${gapDays} ngày trước "${sch.tour_name}" (Yêu cầu nghỉ ít nhất 2 ngày để đảm bảo an toàn lái xe).\nVui lòng chọn Tài xế khác hoặc đổi ngày!`);
                            if (depYearNum && depMonthNum) setSelectedMonth(`${depYearNum}-${String(depMonthNum).padStart(2, '0')}`);
                            return;
                        }
                        if (depStart > sch.end && (depStart - sch.end) < TWO_DAYS_MS) {
                            const gapDays = Math.ceil((depStart - sch.end) / (24 * 60 * 60 * 1000));
                            alert(`⚠️ ${depLabel}: Tài xế ${driverName} chỉ rảnh ${gapDays} ngày sau "${sch.tour_name}" (Yêu cầu nghỉ ít nhất 2 ngày để đảm bảo an toàn lái xe).\nVui lòng chọn Tài xế khác hoặc đổi ngày!`);
                            if (depYearNum && depMonthNum) setSelectedMonth(`${depYearNum}-${String(depMonthNum).padStart(2, '0')}`);
                            return;
                        }
                    }
                }

                // KIỂM TRA RÀNG BUỘC XE (Bảo dưỡng & Rảnh trước sau 1 ngày)
                if (dep.vehicle_number) {
                    const assignedVehicle = (fleetVehicles || []).find(v => v.license_plate === dep.vehicle_number);
                    if (assignedVehicle && (assignedVehicle.status === 'MAINTENANCE' || assignedVehicle.status === 'REPAIR' || assignedVehicle.status === 'INACTIVE' || assignedVehicle.status === 'Bảo dưỡng' || assignedVehicle.current_maintenance)) {
                        const statusText = (assignedVehicle.status === 'REPAIR' || assignedVehicle.status === 'MAINTENANCE' || assignedVehicle.status === 'Bảo dưỡng') ? 'bảo dưỡng/sửa chữa' : 'không hoạt động';
                        const confirmRemove = window.confirm(
                            `⚠️ ${depLabel}: Xe ${dep.vehicle_number} hiện đang ở trạng thái ${statusText}.\n\n` +
                            `Bạn có muốn tự động BỎ CHỌN xe này cho đợt trên để hoàn tất lưu lịch trình không?\n\n` +
                            `• Nhấn [OK]: Hệ thống tự động gỡ biển số xe này và tiếp tục lưu lịch trình.\n` +
                            `• Nhấn [Hủy / Cancel]: Chuyển sang Tháng ${depMonthNum}/${depYearNum} để bạn tự tay chọn xe khác.`
                        );

                        if (confirmRemove) {
                            dep.vehicle_number = '';
                            const up = [...departures];
                            up[i].vehicle_number = '';
                            setDepartures(up);
                        } else {
                            if (depYearNum && depMonthNum) setSelectedMonth(`${depYearNum}-${String(depMonthNum).padStart(2, '0')}`);
                            return;
                        }
                    }

                    if (dep.vehicle_number) {
                        const depStart = parseDateToMs(dep.departure_date);
                        const depEnd = parseDateToMs(dep.return_date);
                        const ONE_DAY_MS = 24 * 60 * 60 * 1000;

                        const otherSchs = guideSchedules ? guideSchedules.filter(sch => sch.tour_id !== selectedTour.tour_id) : [];
                        const vOtherSchs = otherSchs.filter(s => s.vehicle_number === dep.vehicle_number && s.departure_date && s.return_date);
                        const vSameTourSchs = departures.filter((d, idx) => idx !== i && d.vehicle_number === dep.vehicle_number && d.departure_date && d.return_date);

                        const allVehToCheck = [
                            ...vOtherSchs.map(s => ({
                                tour_name: s.tour_name || 'Tour khác',
                                start: parseDateToMs(s.departure_date),
                                end: parseDateToMs(s.return_date)
                            })),
                            ...vSameTourSchs.map(d => ({
                                tour_name: 'một đợt khởi hành khác của tour này',
                                start: parseDateToMs(d.departure_date),
                                end: parseDateToMs(d.return_date)
                            }))
                        ];

                        for (const sch of allVehToCheck) {
                            if (!sch.start || !sch.end) continue;
                            const blockedStart = sch.start - ONE_DAY_MS;
                            const blockedEnd = sch.end + ONE_DAY_MS;
                            if (depStart <= blockedEnd && depEnd >= blockedStart) {
                                alert(`⚠️ ${depLabel}: Xe ${dep.vehicle_number} chưa đảm bảo rảnh trước và sau 1 ngày so với lịch chạy "${sch.tour_name}".\n(Ví dụ: Lịch chạy 12-14 thì xe không được chạy từ 11-15)\nVui lòng chọn xe khác!`);
                                if (depYearNum && depMonthNum) setSelectedMonth(`${depYearNum}-${String(depMonthNum).padStart(2, '0')}`);
                                return;
                            }
                        }
                    }
                }
            }
        }

        setLoading(true);
        try {
            const token = localStorage.getItem('token');
            const departuresToSave = departures.map(dep => {
                if (isFlightTour) {
                    return {
                        ...dep,
                        driver_id: null,
                        vehicle_number: null
                    };
                }
                return dep;
            });

            const res = await axios.post(`http://localhost:5000/api/tours/admin/save`, {
                tour_id: selectedTour.tour_id,
                tour_name: selectedTour.tour_name,
                destination: selectedTour.destination,
                duration_days: selectedTour.duration_days,
                description: selectedTour.description,
                status: selectedTour.status,
                existing_image_url: selectedTour.image_url,
                base_cost: baseCost,
                markup_percent: markupPercent,
                base_price: basePrice,
                itineraryDays: JSON.stringify(itineraryDays),
                departures: JSON.stringify(departuresToSave)
            }, { headers: { Authorization: `Bearer ${token}` } });

            if (res.data.success) {
                fetchInitialData();
                await Promise.all([
                    fetchGuideSchedules(),
                    fetchDriverSchedules(),
                    handleSelectTour(selectedTour)
                ]);
                alert(`🎉 Đã lưu cấu hình lịch trình & phân công nhân sự thành công cho Tour: ${selectedTour.tour_name}`);

                // Tự động chuyển selectedMonth sang tháng của đợt vừa lưu nếu đang lọc theo tháng cụ thể
                if (selectedMonth !== 'all' && departures.length > 0) {
                    const lastDep = departures[departures.length - 1];
                    if (lastDep && lastDep.departure_date) {
                        const d = new Date(lastDep.departure_date);
                        const savedMonthStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
                        if (savedMonthStr !== selectedMonth) {
                            setSelectedMonth(savedMonthStr);
                        }
                    }
                }
            }
        } catch (e) { 
            alert(e?.response?.data?.message || "Lỗi khi lưu lịch trình khởi hành!"); 
        } finally { 
            setLoading(false); 
        }
    };
    
    const handleActivateTour = async () => {
        if (!window.confirm('Bạn có chắc chắn muốn mở bán Tour này ra website không?')) return;
        setLoading(true);
        try {
            const token = localStorage.getItem('token');
            const res = await axios.put(`http://localhost:5000/api/tours/admin/status/${selectedTour.tour_id}`, { status: 'Active' }, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.data.success) {
                alert('🚀 Đã mở bán Tour thành công!');
                setSelectedTour({ ...selectedTour, status: 'Active' });
                setTours(tours.map(t => t.tour_id === selectedTour.tour_id ? { ...t, status: 'Active' } : t));
            }
        } catch (error) {
            console.error(error);
            alert('Lỗi khi mở bán tour!');
        } finally {
            setLoading(false);
        }
    };

    const handleDepartureDateChange = (idx, value) => {
        const up = [...departures];
        up[idx].departure_date = value;
        
        if (value && selectedTour?.duration_days) {
            const depDate = new Date(value);
            depDate.setDate(depDate.getDate() + (Number(selectedTour.duration_days) - 1));
            up[idx].return_date = depDate.toISOString().split('T')[0];
        }
        
        setDepartures(up);
    };

    const formatDateStr = (dateStr) => {
        if (!dateStr) return 'Chưa chọn';
        const d = new Date(dateStr);
        return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
    };

    const handleAddNewDeparture = (tourObj = null, targetMonth = null) => {
        const targetTour = tourObj || selectedTour;
        if (!targetTour) return;

        const isFixedTour = activeTourTab !== 'custom' && !targetTour.is_custom;
        const minAllowedDate = isFixedTour ? minFixedDepDateStr : todayStr;
        let defaultDepDate = minAllowedDate;
        const duration = Number(targetTour.duration_days || 1);
        let origM = null;

        if (targetMonth && targetMonth !== 'all') {
            const parts = targetMonth.split('-');
            const yearNum = parts[0] || currentYear;
            const monthNum = parts[1] || String(new Date().getMonth() + 1).padStart(2, '0');
            origM = Number(monthNum);
            const candidateDate = `${yearNum}-${monthNum}-15`;
            if (candidateDate >= minAllowedDate) {
                defaultDepDate = candidateDate;
            } else {
                const [minY, minM] = minAllowedDate.split('-');
                origM = Number(minM);
                setSelectedMonth(`${minY}-${minM}`);
            }
        } else {
            const [minY, minM] = minAllowedDate.split('-');
            origM = Number(minM);
        }

        let defaultRetDate = defaultDepDate;
        if (defaultDepDate) {
            const [ry, rm, rd] = defaultDepDate.split('-').map(Number);
            const d = new Date(Date.UTC(ry, rm - 1, rd));
            d.setUTCDate(d.getUTCDate() + (duration - 1));
            defaultRetDate = d.toISOString().split('T')[0];
        }

        const newDep = {
            departure_date: defaultDepDate,
            return_date: defaultRetDate,
            max_slots: 30,
            guide_id: null,
            driver_id: null,
            vehicle_number: '',
            status: 'Open',
            _originalMonth: origM
        };

        setDepartures(prev => [...prev, newDep]);
    };

    // Hàm so sánh và khớp điểm đến thông minh (khớp cả destination lẫn tên tour/lộ trình)
    const matchDestination = (t, destFilter) => {
        if (!destFilter || destFilter === 'all') return true;
        const filterNorm = destFilter.toLowerCase().trim();
        const destNorm = (t.destination || '').toLowerCase().trim();
        if (destNorm === filterNorm || destNorm.includes(filterNorm) || filterNorm.includes(destNorm)) return true;
        const nameNorm = (t.tour_name || '').toLowerCase();
        if (nameNorm.includes(filterNorm)) return true;
        return false;
    };

    // Danh sách toàn bộ tỉnh thành & điểm đến du lịch phong phú
    const uniqueDestinations = Array.from(new Set([
        ...tours.map(t => t.destination).filter(Boolean),
        ...dbDestinations,
        ...VIETNAM_POPULAR_DESTINATIONS
    ])).sort((a, b) => a.localeCompare(b, 'vi'));

    const filteredTours = tours.filter(t => matchDestination(t, selectedDestination));

    const checkDateMatchesMonthYear = (dateStr, targetMonth, targetYear = currentYear) => {
        if (!dateStr) return false;
        if (dateStr instanceof Date) {
            return dateStr.getFullYear() === Number(targetYear) && (dateStr.getMonth() + 1) === Number(targetMonth);
        }
        const str = String(dateStr).trim();
        const parts = str.split('T')[0].split('-');
        if (parts.length >= 2 && parts[0].length === 4) {
            return Number(parts[0]) === Number(targetYear) && Number(parts[1]) === Number(targetMonth);
        }
        const d = new Date(dateStr);
        if (!isNaN(d.getTime())) {
            return d.getFullYear() === Number(targetYear) && (d.getMonth() + 1) === Number(targetMonth);
        }
        return false;
    };

    const getToursForMonth = (m) => {
        const baseTours = filteredTours.filter(t => 
            activeTourTab === 'custom' ? t.is_custom === 1 : (t.is_custom === 0 || !t.is_custom)
        );

        return baseTours.filter(t => {
            const tourIdNum = Number(t.tour_id);

            // 1. Nếu tour này đang mở trong selectedTour, kiểm tra departures đang có trong state
            if (selectedTour && Number(selectedTour.tour_id) === tourIdNum) {
                const hasInCurrentDepartures = (departures || []).some(dep => 
                    checkDateMatchesMonthYear(dep.departure_date, m) || dep._originalMonth === m
                );
                if (hasInCurrentDepartures) return true;
            }

            // 2. Kiểm tra trong departure_dates có sẵn trên t (từ bảng tours)
            if (t.departure_dates) {
                const datesArr = String(t.departure_dates).split(',');
                const hasInTourDates = datesArr.some(dStr => checkDateMatchesMonthYear(dStr.trim(), m));
                if (hasInTourDates) return true;
            }

            // 3. Kiểm tra trong guideSchedules (lịch đã lưu từ CSDL)
            return (guideSchedules || []).some(sch => {
                if (Number(sch.tour_id) !== tourIdNum) return false;
                return checkDateMatchesMonthYear(sch.departure_date, m);
            });
        });
    };

    const getTourDeparturesCountInMonth = (t, m) => {
        if (!m) return 0;
        const tourIdNum = Number(t.tour_id);
        if (selectedTour && Number(selectedTour.tour_id) === tourIdNum) {
            return (departures || []).filter(dep => checkDateMatchesMonthYear(dep.departure_date, m)).length;
        }
        const fromGuide = (guideSchedules || []).filter(sch => 
            Number(sch.tour_id) === tourIdNum && checkDateMatchesMonthYear(sch.departure_date, m)
        ).length;
        if (fromGuide > 0) return fromGuide;
        if (t.departure_dates) {
            return String(t.departure_dates).split(',').filter(dStr => 
                checkDateMatchesMonthYear(dStr.trim(), m)
            ).length;
        }
        return 0;
    };

    const formatShortDateVN = (dateVal) => {
        if (!dateVal) return '';
        const s = String(dateVal).split('T')[0];
        const parts = s.split('-');
        if (parts.length !== 3) return s;
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
    };

    const getCustomTourMeta = (t) => {
        const depDateStr = t.primary_departure_date ? String(t.primary_departure_date).split('T')[0] : '';
        const retDateStr = t.primary_return_date ? String(t.primary_return_date).split('T')[0] : '';
        const isPastOrDone = Boolean(
            t.primary_departure_status === 'Completed' ||
            (retDateStr && retDateStr < todayStr) ||
            (depDateStr && depDateStr < todayStr)
        );
        const needsDriver = t.custom_needs_driver !== undefined ? Boolean(t.custom_needs_driver) : !t.tour_is_flight;
        const needsGuide = t.custom_needs_guide !== false && t.custom_needs_guide !== 0;
        const hasDriver = Boolean(t.primary_driver_id);
        const hasGuide = Boolean(t.primary_guide_id);
        const missing = [];
        if (needsDriver && !hasDriver) missing.push('Tài xế');
        if (needsGuide && !hasGuide) missing.push('HDV');
        return {
            depDateStr,
            retDateStr,
            isPastOrDone,
            needsDriver,
            needsGuide,
            hasDriver,
            hasGuide,
            missing,
            staffReady: missing.length === 0
        };
    };

    const customPendingAssignCount = useMemo(() => {
        return tours
            .filter(t => t.is_custom === 1 || t.is_custom === true)
            .filter(t => {
                const meta = getCustomTourMeta(t);
                return !meta.isPastOrDone && !meta.staffReady;
            }).length;
    }, [tours, todayStr]);

    // Xác định các tháng cần hiển thị
    const monthsToRender = selectedMonth === 'all' 
        ? Array.from({ length: 12 }, (_, i) => i + 1)
        : [Number(selectedMonth.split('-')[1])];

    const customToursBase = useMemo(() => {
        return tours
            .filter(t => t.is_custom === 1 || t.is_custom === true)
            .filter(t => selectedDestination === 'all' || (t.destination && t.destination.toLowerCase().includes(selectedDestination.toLowerCase())))
            .filter(t => {
                if (!customSearchTerm.trim()) return true;
                const q = customSearchTerm.trim().toLowerCase();
                return (t.tour_name && t.tour_name.toLowerCase().includes(q)) ||
                    (t.destination && t.destination.toLowerCase().includes(q));
            });
    }, [tours, selectedDestination, customSearchTerm]);

    const customFilterCounts = useMemo(() => {
        let needs_staff = 0;
        let ready = 0;
        let past = 0;
        customToursBase.forEach(t => {
            const meta = getCustomTourMeta(t);
            if (meta.isPastOrDone) past++;
            else if (!meta.staffReady) needs_staff++;
            else ready++;
        });
        return { all: customToursBase.length, needs_staff, ready, past };
    }, [customToursBase, todayStr]);

    const customToursList = useMemo(() => {
        return customToursBase
            .filter(t => {
                if (customStaffFilter === 'all') return true;
                const meta = getCustomTourMeta(t);
                if (customStaffFilter === 'past') return meta.isPastOrDone;
                if (customStaffFilter === 'needs_staff') return !meta.isPastOrDone && !meta.staffReady;
                if (customStaffFilter === 'ready') return !meta.isPastOrDone && meta.staffReady;
                return true;
            })
            .sort((a, b) => {
                const mA = getCustomTourMeta(a);
                const mB = getCustomTourMeta(b);
                const rankA = mA.isPastOrDone ? 2 : (!mA.staffReady ? 0 : 1);
                const rankB = mB.isPastOrDone ? 2 : (!mB.staffReady ? 0 : 1);
                if (rankA !== rankB) return rankA - rankB;
                if (mA.depDateStr && mB.depDateStr) return mA.depDateStr.localeCompare(mB.depDateStr);
                return Number(b.tour_id) - Number(a.tour_id);
            });
    }, [customToursBase, customStaffFilter, todayStr]);

    const handleSwitchToFixedTab = () => {
        const nowYear = new Date().getFullYear();
        const nowMonthStr = `${nowYear}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
        setActiveTourTab('fixed');
        setSelectedTour(null);
        setCurrentYear(nowYear);
        setSelectedMonth(nowMonthStr);
    };

    const handleSwitchToCustomTab = () => {
        setActiveTourTab('custom');
        setSelectedTour(null);
        setSelectedMonth('all');

        const customTours = tours.filter(t => t.is_custom === 1 || t.is_custom === true);
        const hasInCurrentYear = customTours.some(t => {
            const meta = getCustomTourMeta(t);
            return meta.depDateStr && Number(meta.depDateStr.split('-')[0]) === Number(currentYear);
        });
        if (!hasInCurrentYear && customTours.length > 0) {
            const pendingTour = customTours
                .map(t => ({ t, meta: getCustomTourMeta(t) }))
                .filter(x => !x.meta.isPastOrDone && !x.meta.staffReady && x.meta.depDateStr)
                .sort((a, b) => a.meta.depDateStr.localeCompare(b.meta.depDateStr))[0];
            const anyTour = customTours
                .map(t => ({ t, meta: getCustomTourMeta(t) }))
                .filter(x => x.meta.depDateStr)
                .sort((a, b) => a.meta.depDateStr.localeCompare(b.meta.depDateStr))[0];
            const target = pendingTour || anyTour;
            if (target) {
                const targetYear = Number(target.meta.depDateStr.split('-')[0]);
                if (!Number.isNaN(targetYear)) setCurrentYear(targetYear);
            }
        }
    };

    const displayGroups = monthsToRender.map(m => {
        let toursInGroup = getToursForMonth(m);
        if (activeTourTab === 'custom') {
            toursInGroup = [...toursInGroup].sort((a, b) => {
                const mA = getCustomTourMeta(a);
                const mB = getCustomTourMeta(b);
                const rankA = mA.isPastOrDone ? 2 : (!mA.staffReady ? 0 : 1);
                const rankB = mB.isPastOrDone ? 2 : (!mB.staffReady ? 0 : 1);
                if (rankA !== rankB) return rankA - rankB;
                if (mA.depDateStr && mB.depDateStr) return mA.depDateStr.localeCompare(mB.depDateStr);
                return Number(b.tour_id) - Number(a.tour_id);
            });
        }
        return { key: m, m, toursInGroup };
    });

    return (
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%', fontFamily: '"Outfit", "Inter", sans-serif', background: '#f5f7fa', overflowY: 'auto' }}>
            <div className="page-header" style={{ marginBottom: '25px', padding: '0 24px', paddingTop: '24px' }}>
                <h2 style={{ fontSize: '28px', color: '#111827', fontWeight: '800', margin: '0 0 8px 0', letterSpacing: '-0.5px' }}>🚀 Quản Lý Điều Hành</h2>
                <p style={{ color: '#4b5563', fontSize: '15px', margin: 0, fontWeight: '500' }}>Phân bổ lịch chạy, thiết lập thời gian và phân công Hướng dẫn viên.</p>
            </div>

            <div style={{ flex: 1, padding: '0 24px 40px 24px', maxWidth: '1400px', margin: '0 auto', width: '100%' }}>
                
                {/* 1. THANH LOẠI TOUR (TOUR CỐ ĐỊNH & THIẾT KẾ RIÊNG) */}
                <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', background: '#e2e8f0', padding: '6px', borderRadius: '14px', width: 'fit-content' }}>
                    <button 
                        onClick={handleSwitchToFixedTab}
                        style={{ padding: '10px 24px', background: activeTourTab === 'fixed' ? '#fff' : 'transparent', color: activeTourTab === 'fixed' ? '#0194f3' : '#475569', border: 'none', borderRadius: '10px', fontWeight: '700', fontSize: '15px', cursor: 'pointer', boxShadow: activeTourTab === 'fixed' ? '0 2px 8px rgba(0,0,0,0.05)' : 'none', transition: 'all 0.2s' }}
                    >
                        Tour Cố Định
                    </button>
                    <button 
                        onClick={handleSwitchToCustomTab}
                        style={{ padding: '10px 24px', background: activeTourTab === 'custom' ? '#fff' : 'transparent', color: activeTourTab === 'custom' ? '#0194f3' : '#475569', border: 'none', borderRadius: '10px', fontWeight: '700', fontSize: '15px', cursor: 'pointer', boxShadow: activeTourTab === 'custom' ? '0 2px 8px rgba(0,0,0,0.05)' : 'none', transition: 'all 0.2s', display: 'flex', alignItems: 'center', gap: '8px' }}
                    >
                        <span>Thiết Kế Riêng</span>
                        {customPendingAssignCount > 0 && (
                            <span style={{ background: '#f59e0b', color: '#fff', fontSize: '11px', fontWeight: '800', padding: '2px 7px', borderRadius: '999px' }}>
                                {customPendingAssignCount}
                            </span>
                        )}
                    </button>
                </div>

                {/* 2. THANH THỜI GIAN VẬN HÀNH 12 THÁNG TRONG NĂM (ĐỒNG BỘ CHO CẢ 2 TAB) */}
                <MasterOperationalTimeline 
                    guideSchedules={guideSchedules} 
                    selectedMonth={selectedMonth} 
                    setSelectedMonth={setSelectedMonth} 
                    currentYear={currentYear}
                    onYearChange={handleYearChange}
                    tours={filteredTours}
                    activeTourTab={activeTourTab}
                    uniqueDestinations={uniqueDestinations}
                    selectedDestination={selectedDestination}
                    setSelectedDestination={setSelectedDestination}
                    getCustomTourMeta={getCustomTourMeta}
                />

                {/* 3. KHU VỰC DANH SÁCH TOUR */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                    {displayGroups.map(({ key: groupKey, m, toursInGroup: toursInMonth }) => {
                        const tourIdsInMonth = new Set(toursInMonth.map(t => t.tour_id));
                        
                        // Đếm chính xác số đợt khởi hành thực tế của các tour trong nhóm/tháng
                        let monthSchedulesCount = 0;
                        if (m === null) {
                            monthSchedulesCount = toursInMonth.length;
                        } else {
                            toursInMonth.forEach(t => {
                                const tourIdNum = Number(t.tour_id);
                                if (selectedTour && Number(selectedTour.tour_id) === tourIdNum) {
                                    monthSchedulesCount += (departures || []).filter(dep => 
                                        checkDateMatchesMonthYear(dep.departure_date, m)
                                    ).length;
                                } else {
                                    const fromGuide = (guideSchedules || []).filter(sch => 
                                        Number(sch.tour_id) === tourIdNum && checkDateMatchesMonthYear(sch.departure_date, m)
                                    ).length;
                                    if (fromGuide > 0) {
                                        monthSchedulesCount += fromGuide;
                                    } else if (t.departure_dates) {
                                        monthSchedulesCount += String(t.departure_dates).split(',').filter(dStr => 
                                            checkDateMatchesMonthYear(dStr.trim(), m)
                                        ).length;
                                    }
                                }
                            });
                        }
                        
                        // Nếu đang chọn "Tất cả" (Tour Cố Định) và tháng này không có tour thì bỏ qua cho gọn giao diện
                        if (m !== null && selectedMonth === 'all' && toursInMonth.length === 0) return null;

                        return (
                            <div key={groupKey} style={{ background: '#ffffff', borderRadius: '20px', border: '1px solid #cbd5e1', padding: '24px', boxShadow: '0 4px 16px rgba(0,0,0,0.02)' }}>
                                
                                {/* HEADER KHU VỰC */}
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '2px solid #f1f5f9', paddingBottom: '14px', flexWrap: 'wrap', gap: '12px' }}>
                                    <h3 style={{ margin: 0, fontSize: '19px', color: '#1e3a8a', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        {m === null ? (
                                            <><span>✨</span> TẤT CẢ TOUR THIẾT KẾ RIÊNG</>
                                        ) : (
                                            <><span>📅</span> THÁNG {m} / {currentYear}</>
                                        )}
                                    </h3>
                                    
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                                        {/* Nút Mở Giao diện Chọn Tour Chuyên nghiệp (chỉ áp dụng cho Tour Cố Định) */}
                                        {activeTourTab !== 'custom' && m !== null && (
                                        <button 
                                            type="button"
                                            onClick={() => {
                                                setAddDepartureModalMonth(m);
                                                setModalSearchTerm('');
                                                setModalDestinationFilter('all');
                                                setModalStatusFilter('all');
                                            }}
                                            style={{
                                                padding: '7px 16px',
                                                fontSize: '13px',
                                                fontWeight: '700',
                                                color: '#0284c7',
                                                background: '#f0f9ff',
                                                border: '1.5px solid #0284c7',
                                                borderRadius: '10px',
                                                cursor: 'pointer',
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '6px',
                                                boxShadow: '0 2px 6px rgba(2, 132, 199, 0.1)',
                                                transition: 'all 0.2s ease'
                                            }}
                                            onMouseEnter={(e) => { e.currentTarget.style.background = '#e0f2fe'; e.currentTarget.style.borderColor = '#0369a1'; }}
                                            onMouseLeave={(e) => { e.currentTarget.style.background = '#f0f9ff'; e.currentTarget.style.borderColor = '#0284c7'; }}
                                            title={`Mở bảng chọn tour có tìm kiếm và bộ lọc điểm đến cho Tháng ${m}`}
                                        >
                                            <span style={{ fontSize: '14px', color: '#0284c7' }}>➕</span> Chọn Tour để mở đợt bán mới trong Tháng {m}...
                                        </button>
                                        )}

                                        <span style={{ background: monthSchedulesCount > 0 ? '#0284c7' : '#94a3b8', color: '#ffffff', padding: '4px 14px', borderRadius: '14px', fontSize: '12px', fontWeight: '800' }}>
                                            🚀 {monthSchedulesCount} đợt khởi hành ({toursInMonth.length} tour)
                                        </span>
                                    </div>
                                </div>

                                {/* NẾU KHÔNG CÓ TOUR */}
                                {toursInMonth.length === 0 ? (
                                    <div style={{ textAlign: 'center', padding: '36px', background: '#f8fafc', borderRadius: '14px', border: '2px dashed #cbd5e1', color: '#64748b', fontSize: '14px', fontWeight: '600' }}>
                                        {m === null
                                            ? '✨ Không có tour thiết kế riêng nào phù hợp với bộ lọc hiện tại'
                                            : `🗓️ Chưa có tour nào có lịch khởi hành trong Tháng ${m}/${currentYear}`}
                                    </div>
                                ) : (
                                    /* DANH SÁCH TOUR VÀ LỊCH CHẠY */
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                        {toursInMonth.map(t => {
                                            const isExpanded = selectedTour?.tour_id === t.tour_id;
                                            const isCustomCard = activeTourTab === 'custom' || t.is_custom === 1 || t.is_custom === true;
                                            const customMeta = isCustomCard ? getCustomTourMeta(t) : null;

                                            return (
                                                <div key={t.tour_id} style={{ background: '#fff', borderRadius: '18px', border: isExpanded ? '2px solid #0194f3' : '1px solid #e2e8f0', overflow: 'hidden', boxShadow: isExpanded ? '0 12px 30px rgba(1, 148, 243, 0.15)' : '0 2px 8px rgba(0,0,0,0.02)', transition: 'all 0.3s ease' }}>
                                                    
                                                    {/* TOUR HEADER (CLICK ĐỂ MỞ RỘNG / THU GỌN) */}
                                                    <div 
                                                        onClick={() => isExpanded ? setSelectedTour(null) : handleSelectTour(t)}
                                                        style={{ padding: '20px 24px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: isExpanded ? '#f8fafc' : '#fff', borderBottom: isExpanded ? '1px solid #e2e8f0' : 'none', gap: '12px', flexWrap: 'wrap' }}
                                                    >
                                                        <div>
                                                            <h4 style={{ margin: '0 0 6px 0', fontSize: '18px', fontWeight: '800', color: isExpanded ? '#0369a1' : '#111827' }}>
                                                                🚩 {t.tour_name}
                                                            </h4>
                                                            <div style={{ fontSize: '13px', color: '#64748b', fontWeight: '500', display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
                                                                {isCustomCard && customMeta?.depDateStr && (
                                                                    <span style={{ color: '#0369a1', fontWeight: '700' }}>
                                                                        📅 {formatShortDateVN(customMeta.depDateStr)}{customMeta.retDateStr ? ` → ${formatShortDateVN(customMeta.retDateStr)}` : ''}
                                                                    </span>
                                                                )}
                                                                {Number(t.duration_days) > 0 && <span>🕒 {t.duration_days} Ngày</span>}
                                                                <span>📍 {t.destination}</span>
                                                                {!isCustomCard && <span style={{ color: '#0ea5e9' }}>💵 Tỷ suất LN: {t.markup_percent}%</span>}
                                                            </div>
                                                        </div>

                                                        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                                                            {isCustomCard ? (
                                                                <span style={{ 
                                                                    fontSize: '12px', 
                                                                    padding: '6px 12px', 
                                                                    borderRadius: '20px', 
                                                                    fontWeight: '700',
                                                                    background: customMeta?.isPastOrDone ? '#f1f5f9' : (!customMeta?.staffReady ? '#fef3c7' : '#ecfdf5'),
                                                                    color: customMeta?.isPastOrDone ? '#475569' : (!customMeta?.staffReady ? '#b45309' : '#059669')
                                                                }}>
                                                                    {customMeta?.isPastOrDone
                                                                        ? '⚫ Đã qua / Hoàn tất'
                                                                        : (!customMeta?.staffReady
                                                                            ? `⚠️ Cần phân công ${customMeta.missing.join(' & ')}`
                                                                            : '✅ Đã phân công nhân sự')}
                                                                </span>
                                                            ) : (
                                                                <span style={{ 
                                                                    fontSize: '12px', 
                                                                    padding: '6px 12px', 
                                                                    borderRadius: '20px', 
                                                                    fontWeight: '700',
                                                                    background: t.status === 'Active' ? '#ecfdf5' : '#fffbeb',
                                                                    color: t.status === 'Active' ? '#059669' : '#d97706'
                                                                }}>
                                                                    {t.status === 'Active' ? 'Đang mở bán' : 'Chờ mở bán'}
                                                                </span>
                                                            )}
                                                            <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: isExpanded ? '#e0f2fe' : '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center', transform: isExpanded ? 'rotate(180deg)' : 'rotate(0)', transition: 'transform 0.3s' }}>
                                                                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={isExpanded ? '#0ea5e9' : '#94a3b8'} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* NỘI DUNG MỞ RỘNG (ĐỢT KHỞI HÀNH & ĐIỀU HÀNH) */}
                                                    {isExpanded && (
                                                        <div style={{ padding: '24px', background: '#fff' }}>
                                                            
                                                            {/* TOOLBAR NÚT THÊM ĐỢT MỚI */}
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                                                                <div style={{ fontWeight: '700', fontSize: '14px', color: '#1e3a8a' }}>
                                                                    {activeTourTab === 'custom'
                                                                        ? `📋 Phân Công Nhân Sự Cho Tour Thiết Kế Riêng (Tài Xế${selectedTour?.custom_needs_guide === false ? ' • Khách tự túc HDV' : ' & HDV'}):`
                                                                        : '📋 Thiết Lập Ngày Khởi Hành, Loại Xe & Phân Công Nhân Sự (HDV / Tài Xế):'}
                                                                </div>
                                                                 {activeTourTab !== 'custom' && (
                                                                    <button onClick={() => handleAddNewDeparture(selectedTour, `${currentYear}-${String(m).padStart(2, '0')}`)} disabled={loading} style={{ padding: '8px 16px', background: '#0ea5e9', color: '#fff', border: 'none', borderRadius: '10px', fontSize: '13px', fontWeight: '700', cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.7 : 1, display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                                        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                                                                        {loading ? 'Đang xử lý...' : 'Thêm Đợt Mới'}
                                                                    </button>
                                                                )}
                                                            </div>

                                                            {/* DANH SÁCH ĐỢT KHỞI HÀNH CỦA THÁNG M */}
                                                            {(() => {
                                                                const monthDepartures = departures
                                                                    .map((dep, realIdx) => ({ ...dep, realIdx }))
                                                                    .filter(dep => {
                                                                        if (!dep.departure_date) return false;
                                                                        if (m === null) return true;
                                                                        
                                                                        const d = new Date(dep.departure_date);
                                                                        const depMonth = d.getMonth() + 1;
                                                                        const depYear = d.getFullYear();

                                                                        return (depYear === currentYear && depMonth === m) || (dep._originalMonth === m);
                                                                    });

                                                                if (monthDepartures.length === 0) {
                                                                    return (
                                                                        <div style={{ textAlign: 'center', padding: '24px', background: '#f8fafc', borderRadius: '14px', border: '2px dashed #cbd5e1', color: '#64748b', fontSize: '13px', fontWeight: '600' }}>
                                                                            {selectedMonth === 'all' ? `🗓️ Tour này chưa có đợt khởi hành nào trong năm ${currentYear}` : `🗓️ Tour này chưa có đợt khởi hành nào trong Tháng ${m}/${currentYear}`}
                                                                        </div>
                                                                    );
                                                                }

                                                                return (
                                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                                                                        {monthDepartures.map((dep) => {
                                                                            const idx = dep.realIdx;


                                                                            const bookedSlots = (dep.departure_id && dep.original_max_slots !== undefined && dep.original_available_slots !== undefined) ? Math.max(0, dep.original_max_slots - dep.original_available_slots) : 0;
                                                                            const hasBookings = bookedSlots > 0;
                                                                            const isCustomTourItem = activeTourTab === 'custom' || Boolean(selectedTour?.is_custom);
            const isPastTour = (!isCustomTourItem && dep.status === 'Closed') || dep.status === 'Completed' || (dep.return_date && dep.return_date < todayStr) || (dep.departure_date && dep.departure_date < todayStr);
                                                                            const disableDate = activeTourTab === 'custom' || isPastTour || hasBookings;
                                                                            const disableSlot = activeTourTab === 'custom' || isPastTour;
                                                                            
                                                                            // LỌC HƯỚNG DẪN VIÊN RẢNH
                                                                            const availableGuides = guides.filter(g => {
                                                                                if (!dep.departure_date || !dep.return_date) return true;
                                                                                
                                                                                const depStart = new Date(dep.departure_date).getTime();
                                                                                const depEnd = new Date(dep.return_date).getTime();
                                                                                const depMonth = new Date(dep.departure_date).getMonth();
                                                                                const depYear = new Date(dep.departure_date).getFullYear();
                                                                                
                                                                                const otherSchedules = guideSchedules ? guideSchedules.filter(sch => sch.tour_id !== selectedTour.tour_id) : [];
                                                                                const guideOtherSchs = otherSchedules.filter(s => s.guide_id === g.user_id && s.departure_date && s.return_date);
                                                                                const guideSameTourSchs = departures.filter((d, i) => i !== idx && Number(d.guide_id) === g.user_id && d.departure_date && d.return_date);
                                                                                
                                                                                const allToCheck = [
                                                                                    ...guideOtherSchs.map(s => ({ start: new Date(s.departure_date).getTime(), end: new Date(s.return_date).getTime() })),
                                                                                    ...guideSameTourSchs.map(d => ({ start: new Date(d.departure_date).getTime(), end: new Date(d.return_date).getTime() }))
                                                                                ];
                                                                                
                                                                                const ONE_DAY = 24 * 60 * 60 * 1000;
                                                                                let toursInThisMonth = 1;
                                                                                
                                                                                for (const sch of allToCheck) {
                                                                                    if (depStart <= sch.end && depEnd >= sch.start) return false;
                                                                                    if (depEnd < sch.start && (sch.start - depEnd) / ONE_DAY < 2) return false;
                                                                                    if (depStart > sch.end && (depStart - sch.end) / ONE_DAY < 2) return false;
                                                                                    if (new Date(sch.start).getMonth() === depMonth && new Date(sch.start).getFullYear() === depYear) {
                                                                                        toursInThisMonth++;
                                                                                    }
                                                                                }
                                                                                
                                                                                if (toursInThisMonth > 4) return false;
                                                                                return true;
                                                                            });
                                                                            
                                                                            const currentGuide = guides.find(g => g.user_id === Number(dep.guide_id));
                                                                            if (currentGuide && !availableGuides.some(g => g.user_id === currentGuide.user_id)) {
                                                                                availableGuides.push({ ...currentGuide, full_name: currentGuide.full_name + ' (Không đủ điều kiện)' });
                                                                            }

                                                                            // LỌC TÀI XẾ RẢNH (YÊU CẦU: NGHỈ ÍT NHẤT 5 NGÀY TRƯỚC VÀ SAU TOUR)
                                                                            const availableDrivers = (drivers || []).filter(drv => {
                                                                                if (!dep.departure_date || !dep.return_date) return true;

                                                                                const depStart = new Date(dep.departure_date).getTime();
                                                                                const depEnd = new Date(dep.return_date).getTime();

                                                                                const otherSchs = driverSchedules ? driverSchedules.filter(sch => sch.tour_id !== selectedTour.tour_id) : [];
                                                                                const drvOtherSchs = otherSchs.filter(s => s.driver_id === drv.user_id && s.departure_date && s.return_date);
                                                                                const drvSameTourSchs = departures.filter((d, i) => i !== idx && Number(d.driver_id) === drv.user_id && d.departure_date && d.return_date);

                                                                                const allToCheck = [
                                                                                    ...drvOtherSchs.map(s => ({ start: new Date(s.departure_date).getTime(), end: new Date(s.return_date).getTime() })),
                                                                                    ...drvSameTourSchs.map(d => ({ start: new Date(d.departure_date).getTime(), end: new Date(d.return_date).getTime() }))
                                                                                ];

                                                                                const TWO_DAYS = 2 * 24 * 60 * 60 * 1000;

                                                                                for (const sch of allToCheck) {
                                                                                    if (depStart <= sch.end && depEnd >= sch.start) return false;
                                                                                    if (depEnd < sch.start && (sch.start - depEnd) < TWO_DAYS) return false;
                                                                                    if (depStart > sch.end && (depStart - sch.end) < TWO_DAYS) return false;
                                                                                }

                                                                                return true;
                                                                            });

                                                                             const currentDriver = (drivers || []).find(drv => drv.user_id === Number(dep.driver_id));
                                                                            if (currentDriver && !availableDrivers.some(drv => drv.user_id === currentDriver.user_id)) {
                                                                                availableDrivers.push({ ...currentDriver, full_name: currentDriver.full_name + ' (Bận / Dưới 2 ngày rảnh)' });
                                                                            }

                                                                            let parsedDesign = null;
                                                                            if (selectedTour?.design_data) {
                                                                                if (typeof selectedTour.design_data === 'string') {
                                                                                    try { parsedDesign = JSON.parse(selectedTour.design_data); } catch(err) { console.error("Error parsing design_data:", err); }
                                                                                } else {
                                                                                    parsedDesign = selectedTour.design_data;
                                                                                }
                                                                            }
                                                                            const minPax = parsedDesign?.costConfig?.minimumPax || 15;
                                                                            
                                                                            // LẤY TÊN, SERVICE_ID VÀ SỐ CHỖ PHƯƠNG TIỆN YÊU CẦU TỪ LỊCH TRÌNH CHI TIẾT / THIẾT KẾ TOUR
                                                                            const selectedTransportObj = parsedDesign?.costConfig?.selectedTransport || parsedDesign?.selectedTransport || null;
                                                                            const reqServiceId = selectedTransportObj?.service_id ? Number(selectedTransportObj.service_id) : null;

                                                                            let vehicleNameToDisplay = selectedTransportObj?.service_name 
                                                                                || selectedTransportObj?.name;

                                                                            if (!vehicleNameToDisplay) {
                                                                                const days = selectedTour?.itineraryDays || selectedTour?.itineraries || parsedDesign?.days || [];
                                                                                for (const day of days) {
                                                                                    const acts = day.places || day.activities || [];
                                                                                    for (const act of acts) {
                                                                                        if (act.activity_type === 'Transport' || act.type === 'Transport' || act.type === 'Di chuyển') {
                                                                                            vehicleNameToDisplay = act.place_name || act.service_name || act.name || act.title;
                                                                                            if (vehicleNameToDisplay) break;
                                                                                        }
                                                                                    }
                                                                                    if (vehicleNameToDisplay) break;
                                                                                }
                                                                            }
                                                                            if (!vehicleNameToDisplay) vehicleNameToDisplay = 'Theo hợp đồng tour';

                                                                            // Nhận diện tour Máy bay / Hàng không
                                                                            const isFlight = Boolean(
                                                                                selectedTransportObj?.service_type === 'Vé máy bay' ||
                                                                                selectedTransportObj?.vehicle_detail_type?.toLowerCase().includes('máy bay') ||
                                                                                selectedTransportObj?.service_name?.toLowerCase().includes('máy bay') ||
                                                                                selectedTransportObj?.service_name?.toLowerCase().includes('hàng không') ||
                                                                                vehicleNameToDisplay?.toLowerCase().includes('máy bay') ||
                                                                                vehicleNameToDisplay?.toLowerCase().includes('hàng không') ||
                                                                                reqServiceId === 1 ||
                                                                                reqServiceId === 2
                                                                            );

                                                                            // LỌC XE THEO SERVICE_ID (LIÊN KẾT BẢNG SERVICES) HOẶC SỐ CHỖ VÀ ĐỘ RẢNH LỊCH TRÌNH
                                                                            let reqCap = Number(selectedTransportObj?.seat_capacity || selectedTransportObj?.capacity || 0);
                                                                            if (reqCap >= 180) reqCap = 0; // Nếu là máy bay, không dùng làm số chỗ xe ô tô
                                                                            if (reqCap === 0 && vehicleNameToDisplay) {
                                                                                const matches = [...vehicleNameToDisplay.matchAll(/(\d+)/g)];
                                                                                if (matches && matches.length > 0) {
                                                                                    const validCaps = [4, 7, 9, 11, 16, 29, 35, 45];
                                                                                    const foundNums = matches.map(m => parseInt(m[1], 10)).filter(n => validCaps.includes(n));
                                                                                    if (foundNums.length > 0) {
                                                                                        reqCap = Math.max(...foundNums);
                                                                                    }
                                                                                }
                                                                            }
                                                                            if (reqCap === 0 && dep.max_slots) {
                                                                                const s = Number(dep.max_slots);
                                                                                if (s <= 4) reqCap = 4;
                                                                                else if (s <= 7) reqCap = 7;
                                                                                else if (s <= 9) reqCap = 9;
                                                                                else if (s <= 11) reqCap = 11;
                                                                                else if (s <= 16) reqCap = 16;
                                                                                else if (s <= 29) reqCap = 29;
                                                                                else reqCap = 45;
                                                                            }

                                                                            const targetCapacity = reqCap || 0;
                                                                            const ONE_DAY_MS = 24 * 60 * 60 * 1000;

                                                                            // LỌC XE CHO TOUR Ô TÔ:
                                                                            // 1. Loại trừ xe đang bảo dưỡng / không hoạt động
                                                                            // 2. Chỉ chọn xe có cùng số chỗ đã thiết kế trong tour
                                                                            // 3. Rảnh trước và sau 1 ngày của lịch trình (Ví dụ: sch 12-14 thì không hiển thị từ 11-15)
                                                                            const freeVehicles = isFlight ? [] : (fleetVehicles || []).filter(v => {
                                                                                if (v.status === 'MAINTENANCE' || v.status === 'INACTIVE' || v.status === 'REPAIR' || v.status === 'Bảo dưỡng' || v.current_maintenance) {
                                                                                    return false;
                                                                                }

                                                                                // Cho phép chọn xe có số chỗ bằng hoặc lớn hơn (nâng hạng xe) số chỗ thiết kế tour
                                                                                const isCapacitySuitable = (targetCapacity > 0)
                                                                                    ? (Number(v.seat_capacity) >= targetCapacity || (reqServiceId && reqServiceId !== 1 && reqServiceId !== 2 && Number(v.service_id) === reqServiceId))
                                                                                    : true;
                                                                                if (!isCapacitySuitable) return false;

                                                                                if (!dep.departure_date || !dep.return_date) return true;

                                                                                const depStart = parseDateToMs(dep.departure_date);
                                                                                const depEnd = parseDateToMs(dep.return_date);
                                                                                if (!depStart || !depEnd) return true;

                                                                                const otherSchedules = guideSchedules ? guideSchedules.filter(sch => sch.tour_id !== selectedTour.tour_id) : [];
                                                                                const vOtherSchs = otherSchedules.filter(s => s.vehicle_number === v.license_plate && s.departure_date && s.return_date);
                                                                                const vSameTourSchs = departures.filter((d, i) => i !== idx && d.vehicle_number === v.license_plate && d.departure_date && d.return_date);

                                                                                const allToCheck = [
                                                                                    ...vOtherSchs.map(s => ({ start: parseDateToMs(s.departure_date), end: parseDateToMs(s.return_date) })),
                                                                                    ...vSameTourSchs.map(d => ({ start: parseDateToMs(d.departure_date), end: parseDateToMs(d.return_date) }))
                                                                                ];

                                                                                for (const sch of allToCheck) {
                                                                                    if (!sch.start || !sch.end) continue;
                                                                                    // Khoảng bận mở rộng ±1 ngày: [sch.start - 1 ngày, sch.end + 1 ngày]
                                                                                    const blockedStart = sch.start - ONE_DAY_MS;
                                                                                    const blockedEnd = sch.end + ONE_DAY_MS;
                                                                                    if (depStart <= blockedEnd && depEnd >= blockedStart) {
                                                                                        return false; // Trùng hoặc không đủ 1 ngày rảnh trước/sau
                                                                                    }
                                                                                }
                                                                                return true;
                                                                            });

                                                                            // Sắp xếp ưu tiên: Xe đúng chuẩn số chỗ lên trước, xe nâng hạng lớn hơn xếp sau
                                                                            const sortedFreeVehicles = [...freeVehicles].sort((a, b) => {
                                                                                const diffA = Math.abs(Number(a.seat_capacity || 0) - targetCapacity);
                                                                                const diffB = Math.abs(Number(b.seat_capacity || 0) - targetCapacity);
                                                                                return diffA - diffB;
                                                                            });

                                                                            const availableVehicles = sortedFreeVehicles.map(v => {
                                                                                const isUpgrade = targetCapacity > 0 && Number(v.seat_capacity) > targetCapacity;
                                                                                const tag = isUpgrade ? ' - Nâng hạng' : '';
                                                                                return {
                                                                                    ...v,
                                                                                    raw_plate: v.license_plate,
                                                                                    license_plate_display: `${v.vehicle_name || v.brand_model || 'Xe'} (${v.seat_capacity} chỗ${tag}) - ${v.license_plate}`
                                                                                };
                                                                            });
                                                                            const currentVehiclePlate = dep.vehicle_number;
                                                                            if (currentVehiclePlate && !isFlight) {
                                                                                const isAlreadyListed = availableVehicles.some(v => v.raw_plate === currentVehiclePlate);
                                                                                if (!isAlreadyListed) {
                                                                                    const foundInFleet = fleetVehicles.find(v => v.license_plate === currentVehiclePlate);
                                                                                    if (foundInFleet) {
                                                                                        const isMaint = foundInFleet.status === 'MAINTENANCE' || foundInFleet.status === 'REPAIR' || foundInFleet.status === 'INACTIVE' || Boolean(foundInFleet.current_maintenance);
                                                                                        availableVehicles.push({
                                                                                            ...foundInFleet,
                                                                                            raw_plate: currentVehiclePlate,
                                                                                            license_plate_display: `${foundInFleet.license_plate} (${isMaint ? 'Đang bảo dưỡng' : 'Bận / Không đủ rảnh ±1 ngày'})`
                                                                                        });
                                                                                    } else {
                                                                                        availableVehicles.push({
                                                                                            vehicle_id: 'current_' + currentVehiclePlate,
                                                                                            raw_plate: currentVehiclePlate,
                                                                                            license_plate_display: `${currentVehiclePlate} (Đã gán)`,
                                                                                            brand_model: 'Đã gán',
                                                                                            seat_capacity: targetCapacity
                                                                                        });
                                                                                    }
                                                                                }
                                                                            }

                                                                            const status = isPastTour ? 'Closed' : (dep.status || 'Open');
                                                                            const statusBg = isPastTour || status === 'Closed' ? '#fee2e2' : (status === 'Completed' ? '#111827' : '#dcfce7');
                                                                            const statusColor = isPastTour || status === 'Closed' ? '#991b1b' : (status === 'Completed' ? '#f9fafb' : '#166534');

                                                                            return (
                                                                                <div key={idx} style={{ display: 'flex', alignItems: 'center', background: isPastTour ? '#fcfcfc' : '#fff', borderRadius: '14px', border: isPastTour ? '1px solid #cbd5e1' : '1px solid #e5e7eb', padding: '14px 18px', gap: '16px', boxShadow: '0 2px 6px rgba(0,0,0,0.02)', flexWrap: 'wrap', opacity: isPastTour ? 0.85 : 1 }}>
                                                                                    
                                                                                    {/* NGÀY ĐI & NGÀY VỀ */}
                                                                                    <div style={{ flex: '0 0 160px' }}>
                                                                                        <div title={isPastTour ? "Tour đã kết thúc (CLOSED) không thể đổi ngày" : (hasBookings ? "Tour đã có khách đặt không thể đổi ngày" : "")}>
                                                                                            <FormattedDateInput
                                                                                                min={(!dep.departure_id && activeTourTab !== 'custom' && !t.is_custom) ? minFixedDepDateStr : todayStr}
                                                                                                value={dep.departure_date}
                                                                                                onChange={isoVal => handleDepartureDateChange(idx, isoVal)}
                                                                                                disabled={disableDate}
                                                                                                style={{ padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: '8px', background: disableDate ? '#f1f5f9' : '#f9fafb', width: '100%', fontFamily: 'inherit', color: disableDate ? '#9ca3af' : '#111827', fontSize: '14px', fontWeight: '600', outline: 'none', cursor: disableDate ? 'not-allowed' : 'pointer', marginBottom: '4px' }}
                                                                                            />
                                                                                        </div>
                                                                                        <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: '500' }}>
                                                                                            Ngày về: <span style={{ color: dep.return_date ? '#374151' : '#9ca3af', fontWeight: '600' }}>{dep.return_date ? formatDateStr(dep.return_date) : '...'}</span>
                                                                                        </div>
                                                                                        {(() => {
                                                                                            if (!dep.departure_date) return null;
                                                                                            const d = new Date(dep.departure_date);
                                                                                            const actualM = d.getMonth() + 1;
                                                                                            const actualY = d.getFullYear();
                                                                                            if (actualM !== m || actualY !== currentYear) {
                                                                                                return (
                                                                                                    <div style={{ fontSize: '11px', color: '#0284c7', background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: '6px', padding: '3px 8px', marginTop: '6px', fontWeight: '700', lineHeight: '1.3' }}>
                                                                                                        🗓️ Thuộc Tháng {actualM}/{actualY} (sẽ chuyển sang mục Tháng {actualM} sau khi lưu)
                                                                                                    </div>
                                                                                                );
                                                                                            }
                                                                                            return null;
                                                                                        })()}
                                                                                    </div>

                                                                                    {/* KHÁCH HÀNG & SLOT */}
                                                                                    <div style={{ flex: '0 0 220px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                                            <div style={{ fontSize: '13px', color: '#374151', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                                                                Khách: <span style={{ color: '#0ea5e9', fontWeight: '700' }}>{bookedSlots}</span> / 
                                                                                                <input 
                                                                                                    type="number" 
                                                                                                    min={hasBookings ? Math.max(1, bookedSlots) : 1} 
                                                                                                    value={dep.max_slots || ''} 
                                                                                                    onChange={e => { 
                                                                                                        let val = e.target.value ? Number(e.target.value) : '';
                                                                                                        const up = [...departures]; 
                                                                                                        up[idx].max_slots = val; 
                                                                                                        setDepartures(up); 
                                                                                                    }} 
                                                                                                    onBlur={e => { 
                                                                                                        let val = e.target.value ? Number(e.target.value) : 1;
                                                                                                        if (hasBookings && val < bookedSlots) {
                                                                                                            alert('⚠️ Không thể giảm số chỗ xuống thấp hơn số lượng khách đã đặt (' + bookedSlots + ' khách)!');
                                                                                                            val = Math.max(val, bookedSlots);
                                                                                                        }
                                                                                                        const up = [...departures]; 
                                                                                                        up[idx].max_slots = val; 
                                                                                                        setDepartures(up); 
                                                                                                    }} 
                                                                                                    disabled={disableSlot} 
                                                                                                    title={isPastTour ? "Tour đã kết thúc (CLOSED) không thể đổi số chỗ" : ""}
                                                                                                    style={{ width: '56px', padding: '3px 6px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '13px', fontWeight: '700', color: '#0f172a', textAlign: 'center', background: disableSlot ? '#f1f5f9' : '#fff', outline: 'none' }} 
                                                                                                />
                                                                                                <span style={{ color: '#64748b', fontSize: '12px', whiteSpace: 'nowrap' }}>(Hòa vốn: {minPax})</span>
                                                                                            </div>
                                                                                        </div>
                                                                                        <div style={{ height: '6px', background: '#f3f4f6', borderRadius: '3px', overflow: 'hidden' }}>
                                                                                            <div style={{ width: `${Math.min(100, (bookedSlots / (dep.max_slots || 1)) * 100)}%`, height: '100%', background: '#0ea5e9', borderRadius: '3px' }}></div>
                                                                                        </div>
                                                                                    </div>

                                                                                    {/* PHÂN CÔNG TÀI XẾ & BIỂN SỐ XE & HDV & TRẠNG THÁI */}
                                                                                    <div style={{ flex: '1', display: 'flex', gap: '8px', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                                                                                        {(isFlight || (isCustomTourItem && selectedTour?.custom_needs_driver === false)) ? (
                                                                                            <>
                                                                                                {/* Phương tiện Máy bay / Khách tự túc */}
                                                                                                <div 
                                                                                                    title={vehicleNameToDisplay}
                                                                                                    style={{ 
                                                                                                        padding: '8px 14px', 
                                                                                                        border: '1px solid #bfdbfe', 
                                                                                                        background: '#eff6ff', 
                                                                                                        borderRadius: '8px', 
                                                                                                        color: '#1d4ed8', 
                                                                                                        fontSize: '13px', 
                                                                                                        fontWeight: '700', 
                                                                                                        display: 'flex', 
                                                                                                        alignItems: 'center', 
                                                                                                        gap: '6px',
                                                                                                        whiteSpace: 'nowrap'
                                                                                                    }}
                                                                                                >
                                                                                                    {isFlight ? `✈️ ${vehicleNameToDisplay}` : '🚘 Khách tự túc phương tiện'}
                                                                                                </div>

                                                                                                {/* Badge Không phân công Tài xế & Xe */}
                                                                                                <div 
                                                                                                    style={{ 
                                                                                                        padding: '8px 12px', 
                                                                                                        border: '1px dashed #cbd5e1', 
                                                                                                        background: '#f8fafc', 
                                                                                                        borderRadius: '8px', 
                                                                                                        color: '#64748b', 
                                                                                                        fontSize: '12px', 
                                                                                                        fontWeight: '600',
                                                                                                        display: 'flex',
                                                                                                        alignItems: 'center',
                                                                                                        gap: '6px',
                                                                                                        whiteSpace: 'nowrap'
                                                                                                    }}
                                                                                                    title="Tour di chuyển bằng máy bay: Không cần phân công tài xế và xe ô tô nội bộ"
                                                                                                >
                                                                                                    🚫 Không điều phối Tài xế & Xe
                                                                                                </div>
                                                             </>
                                                                                        ) : (
                                                                                            <>
                                                                                                {/* Select Tài xế */}
                                                                                                <select 
                                                                                                    value={dep.driver_id || ''} 
                                                                                                    onChange={e => { const up = [...departures]; up[idx].driver_id = e.target.value ? Number(e.target.value) : null; setDepartures(up); }} 
                                                                                                    disabled={isPastTour}
                                                                                                    title={isPastTour ? "Tour đã kết thúc (CLOSED) - Không thể phân công/thay đổi tài xế" : "Chọn tài xế đang rảnh trong vòng 5 ngày"}
                                                                                                    style={{ flex: '1 1 150px', minWidth: '130px', padding: '8px 10px', border: dep.driver_id ? '1px solid #fed7aa' : '1px solid #cbd5e1', background: isPastTour ? '#f1f5f9' : (dep.driver_id ? '#fff7ed' : '#fff'), borderRadius: '8px', color: isPastTour ? '#9ca3af' : (dep.driver_id ? '#c2410c' : '#4b5563'), fontSize: '13px', fontWeight: '600', outline: 'none', cursor: isPastTour ? 'not-allowed' : 'pointer' }}
                                                                                                >
                                                                                                    <option value="" style={{ background: '#fff', color: '#111827' }}>🚗 Chưa chọn Tài xế</option>
                                                                                                    {availableDrivers.map(drv => (
                                                                                                        <option key={drv.user_id} value={drv.user_id} style={{ background: '#fff', color: '#111827' }}>🚗 {drv.full_name}</option>
                                                                                                    ))}
                                                                                                </select>

                                                                                                {/* Tour Thiết Kế Riêng: Chỉ hiển thị cố định phương tiện đã chốt với khách, không cho chọn/đổi xe */}
                                                                                                {isCustomTourItem ? (
                                                                                                    <div
                                                                                                        title={formatVehicleDisplayName(selectedTransportObj) || vehicleNameToDisplay}
                                                                                                        style={{
                                                                                                            flex: '1 1 210px',
                                                                                                            minWidth: '185px',
                                                                                                            padding: '8px 12px',
                                                                                                            border: '1px solid #bae6fd',
                                                                                                            background: '#f0f9ff',
                                                                                                            borderRadius: '8px',
                                                                                                            color: '#0369a1',
                                                                                                            fontSize: '12px',
                                                                                                            fontWeight: '700',
                                                                                                            display: 'flex',
                                                                                                            alignItems: 'center',
                                                                                                            gap: '6px',
                                                                                                            whiteSpace: 'nowrap',
                                                                                                            overflow: 'hidden',
                                                                                                            textOverflow: 'ellipsis'
                                                                                                        }}
                                                                                                    >
                                                                                                        <span>🚘 Xe đã chốt:</span>
                                                                                                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                                                            {formatVehicleDisplayName(selectedTransportObj) || vehicleNameToDisplay}
                                                                                                        </span>
                                                                                                    </div>
                                                                                                ) : (
                                                                                                <div style={{ flex: '1 1 210px', minWidth: '185px', display: 'flex', flexDirection: 'column' }}>
                                                                                                    <select 
                                                                                                        value={dep.vehicle_number || ''} 
                                                                                                        onChange={e => { const up = [...departures]; up[idx].vehicle_number = e.target.value; setDepartures(up); }} 
                                                                                                        disabled={isPastTour}
                                                                                                        title={isPastTour ? "Tour đã kết thúc (CLOSED) - Không thể chọn xe" : `Chọn xe từ ${targetCapacity ? `${targetCapacity} chỗ trở lên` : ''} rảnh trước & sau 1 ngày lịch trình`}
                                                                                                        style={{ width: '100%', padding: '8px 10px', border: dep.vehicle_number ? '1px solid #fde047' : '1px solid #cbd5e1', background: isPastTour ? '#f1f5f9' : (dep.vehicle_number ? '#fefce8' : '#fff'), borderRadius: '8px', color: isPastTour ? '#9ca3af' : (dep.vehicle_number ? '#854d0e' : '#4b5563'), fontSize: '13px', fontWeight: '600', outline: 'none', cursor: isPastTour ? 'not-allowed' : 'pointer' }}
                                                                                                    >
                                                                                                    <option value="" style={{ background: '#fff', color: '#111827' }}>
                                                                                                        🚘 {dep.vehicle_number ? 'Bỏ chọn xe' : `Chọn Xe ${targetCapacity ? `(≥ ${targetCapacity} chỗ)` : ''}`}
                                                                                                    </option>
                                                                                                    {availableVehicles.length === 0 && (
                                                                                                        <option value="" disabled style={{ color: '#ef4444' }}>
                                                                                                            ⚠️ Hết xe ${targetCapacity ? `(≥ ${targetCapacity} chỗ) ` : ''}rảnh (cần rảnh ±1 ngày)
                                                                                                        </option>
                                                                                                    )}
                                                                                                    {availableVehicles.map(v => (
                                                                                                        <option key={v.vehicle_id || v.raw_plate} value={v.raw_plate || v.license_plate} style={{ background: '#fff', color: '#111827' }}>
                                                                                                            🚘 {v.license_plate_display || `${v.vehicle_name || v.brand_model || v.vehicle_type || 'Xe'} (${v.seat_capacity || targetCapacity || '?'} chỗ) - ${v.license_plate}`}
                                                                                                        </option>
                                                                                                    ))}
                                                                                                    </select>
                                                                                                    <div
                                                                                                        title={vehicleNameToDisplay}
                                                                                                        style={{ fontSize: '11px', color: '#64748b', marginTop: '3px', paddingLeft: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                                                                                                    >
                                                                                                        Thiết kế: {formatVehicleDisplayName(selectedTransportObj) || vehicleNameToDisplay}
                                                                                                    </div>
                                                                                                </div>
                                                                                                )}
                                                                                            </>
                                                                                        )}

                                                                                        {/* Select HDV */}
                                                                                        {(isCustomTourItem && selectedTour?.custom_needs_guide === false) ? (
                                                                                            <div
                                                                                                style={{
                                                                                                    flex: '1 1 150px',
                                                                                                    minWidth: '130px',
                                                                                                    padding: '8px 12px',
                                                                                                    border: '1px dashed #cbd5e1',
                                                                                                    background: '#f8fafc',
                                                                                                    borderRadius: '8px',
                                                                                                    color: '#64748b',
                                                                                                    fontSize: '12px',
                                                                                                    fontWeight: '600',
                                                                                                    display: 'flex',
                                                                                                    alignItems: 'center',
                                                                                                    gap: '6px',
                                                                                                    whiteSpace: 'nowrap'
                                                                                                }}
                                                                                                title="Khách hàng chọn tự túc, không yêu cầu Hướng dẫn viên"
                                                                                            >
                                                                                                🚫 Khách tự túc HDV
                                                                                            </div>
                                                                                        ) : (
                                                                                        <select 
                                                                                            value={dep.guide_id || ''} 
                                                                                            onChange={e => { const up = [...departures]; up[idx].guide_id = e.target.value ? Number(e.target.value) : null; setDepartures(up); }} 
                                                                                            disabled={isPastTour}
                                                                                            title={isPastTour ? "Tour đã kết thúc (CLOSED) - Không thể phân công/thay đổi HDV" : ""}
                                                                                            style={{ flex: '1 1 150px', minWidth: '130px', padding: '8px 10px', border: dep.guide_id ? '1px solid #bae6fd' : '1px solid #cbd5e1', background: isPastTour ? '#f1f5f9' : (dep.guide_id ? '#e0f2fe' : '#fff'), borderRadius: '8px', color: isPastTour ? '#9ca3af' : (dep.guide_id ? '#0369a1' : '#4b5563'), fontSize: '13px', fontWeight: '600', outline: 'none', cursor: isPastTour ? 'not-allowed' : 'pointer' }}
                                                                                        >
                                                                                            <option value="" style={{ background: '#fff', color: '#111827' }}>🚩 Chưa chọn HDV</option>
                                                                                            {availableGuides.map(g => (
                                                                                                <option key={g.user_id} value={g.user_id} style={{ background: '#fff', color: '#111827' }}>🚩 {g.full_name}</option>
                                                                                            ))}
                                                                                        </select>
                                                                                        )}

                                                                                        {/* Status (Read-only badge — vận hành quản lý đóng/mở/hoàn tất ở màn hình Vận hành Tour) */}
                                                                                        <span
                                                                                            title="Trạng thái được quản lý tại màn hình ⚙️ Vận hành Tour"
                                                                                            style={{
                                                                                                display: 'inline-flex',
                                                                                                alignItems: 'center',
                                                                                                justifyContent: 'center',
                                                                                                minWidth: '96px',
                                                                                                padding: '7px 10px',
                                                                                                background: statusBg,
                                                                                                borderRadius: '8px',
                                                                                                color: statusColor,
                                                                                                fontSize: '12px',
                                                                                                fontWeight: '800',
                                                                                                whiteSpace: 'nowrap'
                                                                                            }}
                                                                                        >
                                                                                            {isCustomTourItem
                                                                                                ? (status === 'Completed' ? '⚫ Hoàn tất' : '✨ Tour Riêng')
                                                                                                : (status === 'Completed' ? '⚫ Hoàn tất' : (status === 'Closed' || isPastTour ? '🔴 Đã đóng' : '🟢 Mở bán'))}
                                                                                        </span>

                                                                                        {activeTourTab !== 'custom' && !isPastTour && (
                                                                                            <button 
                                                                                                onClick={() => {
                                                                                                    if (hasBookings) {
                                                                                                        alert(`⚠️ Đợt khởi hành ngày ${formatDateStr(dep.departure_date)} hiện đã có ${bookedSlots} khách đặt cọc giữ chỗ!\n\nBạn không thể xóa trực tiếp đợt này. Nếu muốn ngưng nhận khách, vui lòng chuyển Trạng thái sang "KHÓA (CLOSED)".`);
                                                                                                        return;
                                                                                                    }
                                                                                                    if (window.confirm(`Bạn có chắc chắn muốn xóa đợt khởi hành ngày ${formatDateStr(dep.departure_date)} không?`)) {
                                                                                                        setDepartures(departures.filter((_, i) => i !== idx));
                                                                                                    }
                                                                                                }} 
                                                                                                style={{ 
                                                                                                    width: '34px', 
                                                                                                    height: '34px', 
                                                                                                    background: hasBookings ? '#f1f5f9' : '#fef2f2', 
                                                                                                    color: hasBookings ? '#94a3b8' : '#ef4444', 
                                                                                                    border: 'none', 
                                                                                                    borderRadius: '50%', 
                                                                                                    cursor: hasBookings ? 'not-allowed' : 'pointer', 
                                                                                                    display: 'flex', 
                                                                                                    alignItems: 'center', 
                                                                                                    justifyContent: 'center' 
                                                                                                }}
                                                                                                title={hasBookings ? `Đã có ${bookedSlots} khách đặt chỗ - Không thể xóa` : "Xóa Đợt Chạy"}
                                                                                            >
                                                                                                ✕
                                                                                            </button>
                                                                                        )}
                                                                                    </div>

                                                                                </div>
                                                                            );
                                                                        })}
                                                                    </div>
                                                                );
                                                            })()}

                                                            {/* ACTION BUTTONS LƯU LỊCH & MỞ BÁN */}
                                                            {departures.length > 0 && (
                                                                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '14px', marginTop: '24px', paddingTop: '16px', borderTop: '1px solid #e5e7eb' }}>
                                                                    <button onClick={handleSaveDepartures} disabled={loading} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 24px', background: '#111827', color: '#fff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: '700', cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.75 : 1, boxShadow: '0 4px 12px rgba(17, 24, 39, 0.2)' }}>
                                                                        {loading ? '⏳ Đang lưu...' : '💾 Lưu Lịch Trình'}
                                                                    </button>
                                                                    {selectedTour.status === 'Approved' && (
                                                                        <button onClick={handleActivateTour} disabled={loading} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 24px', background: '#0194f3', color: '#fff', border: 'none', borderRadius: '12px', fontSize: '14px', fontWeight: '700', cursor: 'pointer', boxShadow: '0 4px 12px rgba(1, 148, 243, 0.3)' }}>
                                                                            🚀 Mở Bán Tour
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            )}
                                                            
                                                            {(() => {
                                                                const customDepDate = m === null && departures[0]?.departure_date ? new Date(departures[0].departure_date) : null;
                                                                const calYear = customDepDate && !Number.isNaN(customDepDate.getTime()) ? customDepDate.getFullYear() : currentYear;
                                                                const calMonth = customDepDate && !Number.isNaN(customDepDate.getTime())
                                                                    ? `${calYear}-${String(customDepDate.getMonth() + 1).padStart(2, '0')}`
                                                                    : selectedMonth;
                                                                return (
                                                                    <>
                                                                        {/* BIỂU ĐỒ NGHẼN LỊCH HDV */}
                                                                        <div style={{ marginTop: '30px' }}>
                                                                            <GuideTimelineCalendar 
                                                                                guides={guides}
                                                                                guideSchedules={guideSchedules}
                                                                                selectedMonth={calMonth}
                                                                                currentYear={calYear}
                                                                            />
                                                                        </div>

                                                                        {/* BIỂU ĐỒ NGHẼN LỊCH TÀI XẾ */}
                                                                        <div style={{ marginTop: '20px' }}>
                                                                            <DriverTimelineCalendar 
                                                                                drivers={drivers}
                                                                                driverSchedules={driverSchedules}
                                                                                selectedMonth={calMonth}
                                                                                currentYear={calYear}
                                                                            />
                                                                        </div>
                                                                    </>
                                                                );
                                                            })()}

                                                        </div>
                                                    )}

                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                            </div>
                        );
                    })}
                </div>

                {/* MODAL CHỌN TOUR CHUYÊN NGHIỆP ĐỂ MỞ ĐỢT BÁN */}
                {addDepartureModalMonth !== null && (
                    <div 
                        style={{
                            position: 'fixed',
                            top: 0,
                            left: 0,
                            right: 0,
                            bottom: 0,
                            backgroundColor: 'rgba(15, 23, 42, 0.65)',
                            backdropFilter: 'blur(4px)',
                            zIndex: 9999,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '20px'
                        }}
                        onClick={() => setAddDepartureModalMonth(null)}
                    >
                        <div 
                            style={{
                                background: '#ffffff',
                                borderRadius: '24px',
                                width: '100%',
                                maxWidth: '880px',
                                maxHeight: '90vh',
                                display: 'flex',
                                flexDirection: 'column',
                                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
                                overflow: 'hidden',
                                border: '1px solid #e2e8f0'
                            }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* MODAL HEADER */}
                            <div style={{
                                padding: '20px 24px',
                                borderBottom: '1px solid #f1f5f9',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                background: 'linear-gradient(135deg, #f8fafc 0%, #eff6ff 100%)'
                            }}>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: '19px', fontWeight: '800', color: '#1e3a8a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        <span>➕</span> Chọn Tour Mở Đợt Khởi Hành - Tháng {addDepartureModalMonth} / {currentYear}
                                    </h3>
                                    <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#64748b' }}>
                                        Tìm kiếm, lọc điểm đến và chọn tour phù hợp để tạo đợt chạy mới cho Tháng {addDepartureModalMonth}.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setAddDepartureModalMonth(null)}
                                    style={{
                                        background: '#ffffff',
                                        border: '1px solid #e2e8f0',
                                        width: '36px',
                                        height: '36px',
                                        borderRadius: '50%',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: '#64748b',
                                        fontSize: '16px',
                                        fontWeight: '700',
                                        transition: 'all 0.2s',
                                        boxShadow: '0 2px 5px rgba(0,0,0,0.05)'
                                    }}
                                    onMouseEnter={(e) => { e.currentTarget.style.background = '#fef2f2'; e.currentTarget.style.color = '#ef4444'; }}
                                    onMouseLeave={(e) => { e.currentTarget.style.background = '#ffffff'; e.currentTarget.style.color = '#64748b'; }}
                                >
                                    ✕
                                </button>
                            </div>

                            {/* FILTER & SEARCH BAR */}
                            <div style={{ padding: '16px 24px', background: '#ffffff', borderBottom: '1px solid #f1f5f9', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                                    {/* Search Input */}
                                    <div style={{ flex: '1 1 300px', position: 'relative' }}>
                                        <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: '14px' }}>🔍</span>
                                        <input 
                                            type="text"
                                            placeholder="Tìm kiếm theo tên tour, điểm đến..."
                                            value={modalSearchTerm}
                                            onChange={(e) => setModalSearchTerm(e.target.value)}
                                            style={{
                                                width: '100%',
                                                padding: '10px 14px 10px 38px',
                                                borderRadius: '12px',
                                                border: '1.5px solid #cbd5e1',
                                                fontSize: '14px',
                                                outline: 'none',
                                                boxSizing: 'border-box'
                                            }}
                                        />
                                        {modalSearchTerm && (
                                            <button
                                                type="button"
                                                onClick={() => setModalSearchTerm('')}
                                                style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', cursor: 'pointer', color: '#94a3b8', fontWeight: '700' }}
                                            >
                                                ✕
                                            </button>
                                        )}
                                    </div>

                                    {/* Destination Filter */}
                                    <select
                                        value={modalDestinationFilter}
                                        onChange={(e) => setModalDestinationFilter(e.target.value)}
                                        style={{
                                            padding: '10px 14px',
                                            borderRadius: '12px',
                                            border: '1.5px solid #cbd5e1',
                                            fontSize: '13px',
                                            fontWeight: '600',
                                            color: '#1e293b',
                                            background: '#f8fafc',
                                            cursor: 'pointer',
                                            outline: 'none',
                                            minWidth: '170px'
                                        }}
                                    >
                                        <option value="all">📍 Tất cả điểm đến</option>
                                        {uniqueDestinations.map(d => (
                                            <option key={d} value={d}>📍 {d}</option>
                                        ))}
                                    </select>
                                </div>

                                {/* Status Chips Filter */}
                                {(() => {
                                    const availableTours = tours.filter(t => activeTourTab === 'custom' ? t.is_custom === 1 : (!t.is_custom || t.is_custom === 0));
                                    const needCount = availableTours.filter(t => getTourDeparturesCountInMonth(t, addDepartureModalMonth) === 0).length;
                                    const hasCount = availableTours.filter(t => getTourDeparturesCountInMonth(t, addDepartureModalMonth) > 0).length;

                                    return (
                                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                            <button
                                                type="button"
                                                onClick={() => setModalStatusFilter('all')}
                                                style={{
                                                    padding: '6px 14px',
                                                    borderRadius: '20px',
                                                    fontSize: '12px',
                                                    fontWeight: '700',
                                                    border: modalStatusFilter === 'all' ? '1px solid #0284c7' : '1px solid #e2e8f0',
                                                    background: modalStatusFilter === 'all' ? '#e0f2fe' : '#ffffff',
                                                    color: modalStatusFilter === 'all' ? '#0369a1' : '#64748b',
                                                    cursor: 'pointer',
                                                    transition: 'all 0.15s'
                                                }}
                                            >
                                                Tất cả ({availableTours.length})
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setModalStatusFilter('needs_schedule')}
                                                style={{
                                                    padding: '6px 14px',
                                                    borderRadius: '20px',
                                                    fontSize: '12px',
                                                    fontWeight: '700',
                                                    border: modalStatusFilter === 'needs_schedule' ? '1px solid #f59e0b' : '1px solid #e2e8f0',
                                                    background: modalStatusFilter === 'needs_schedule' ? '#fef3c7' : '#ffffff',
                                                    color: modalStatusFilter === 'needs_schedule' ? '#b45309' : '#64748b',
                                                    cursor: 'pointer',
                                                    transition: 'all 0.15s'
                                                }}
                                            >
                                                ⚠️ Chưa có lịch Tháng {addDepartureModalMonth} ({needCount})
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setModalStatusFilter('has_schedule')}
                                                style={{
                                                    padding: '6px 14px',
                                                    borderRadius: '20px',
                                                    fontSize: '12px',
                                                    fontWeight: '700',
                                                    border: modalStatusFilter === 'has_schedule' ? '1px solid #10b981' : '1px solid #e2e8f0',
                                                    background: modalStatusFilter === 'has_schedule' ? '#ecfdf5' : '#ffffff',
                                                    color: modalStatusFilter === 'has_schedule' ? '#047857' : '#64748b',
                                                    cursor: 'pointer',
                                                    transition: 'all 0.15s'
                                                }}
                                            >
                                                ✅ Đã có lịch Tháng {addDepartureModalMonth} ({hasCount})
                                            </button>
                                        </div>
                                    );
                                })()}
                            </div>

                            {/* TOUR CARDS LIST */}
                            <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                {(() => {
                                    const filteredModalTours = tours
                                        .filter(t => activeTourTab === 'custom' ? t.is_custom === 1 : (!t.is_custom || t.is_custom === 0))
                                        .filter(t => {
                                            if (!matchDestination(t, modalDestinationFilter)) return false;
                                            if (modalSearchTerm.trim()) {
                                                const term = modalSearchTerm.toLowerCase().trim();
                                                const matchName = (t.tour_name || '').toLowerCase().includes(term);
                                                const matchDest = (t.destination || '').toLowerCase().includes(term);
                                                if (!matchName && !matchDest) return false;
                                            }
                                            const countInMonth = getTourDeparturesCountInMonth(t, addDepartureModalMonth);
                                            if (modalStatusFilter === 'needs_schedule' && countInMonth > 0) return false;
                                            if (modalStatusFilter === 'has_schedule' && countInMonth === 0) return false;
                                            return true;
                                        });

                                    if (filteredModalTours.length === 0) {
                                        return (
                                            <div style={{ textAlign: 'center', padding: '40px 20px', color: '#64748b' }}>
                                                <div style={{ fontSize: '32px', marginBottom: '8px' }}>🔎</div>
                                                <div style={{ fontWeight: '700', fontSize: '15px', color: '#1e293b' }}>Không tìm thấy tour phù hợp</div>
                                                <p style={{ fontSize: '13px', margin: '4px 0 0 0' }}>Vui lòng thử từ khóa tìm kiếm khác hoặc bỏ bớt bộ lọc.</p>
                                            </div>
                                        );
                                    }

                                    return filteredModalTours.map(t => {
                                        const countInMonth = getTourDeparturesCountInMonth(t, addDepartureModalMonth);

                                        return (
                                            <div 
                                                key={t.tour_id}
                                                style={{
                                                    border: '1px solid #e2e8f0',
                                                    borderRadius: '16px',
                                                    padding: '14px 18px',
                                                    background: '#ffffff',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'space-between',
                                                    gap: '16px',
                                                    transition: 'all 0.2s',
                                                    boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
                                                }}
                                                onMouseEnter={(e) => { e.currentTarget.style.borderColor = '#0284c7'; e.currentTarget.style.boxShadow = '0 4px 12px rgba(2, 132, 199, 0.08)'; }}
                                                onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#e2e8f0'; e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.02)'; }}
                                            >
                                                <div style={{ flex: 1, minWidth: 0 }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                                                        <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>
                                                            🚩 {t.tour_name}
                                                        </h4>
                                                        {countInMonth === 0 ? (
                                                            <span style={{ background: '#fef3c7', color: '#b45309', padding: '2px 8px', borderRadius: '10px', fontSize: '11px', fontWeight: '700' }}>
                                                                Chưa có lịch T{addDepartureModalMonth}
                                                            </span>
                                                        ) : (
                                                            <span style={{ background: '#ecfdf5', color: '#047857', padding: '2px 8px', borderRadius: '10px', fontSize: '11px', fontWeight: '700' }}>
                                                                {countInMonth} đợt trong T{addDepartureModalMonth}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px', fontSize: '12px', color: '#64748b', fontWeight: '500', flexWrap: 'wrap' }}>
                                                        <span>🕒 {t.duration_days} Ngày</span>
                                                        <span>📍 {t.destination || 'Nhiều tỉnh'}</span>
                                                        <span style={{ color: '#0284c7', fontWeight: '700' }}>💵 Tỷ suất: {t.markup_percent}%</span>
                                                    </div>
                                                </div>

                                                <button
                                                    type="button"
                                                    onClick={async () => {
                                                        const monthStr = `${currentYear}-${String(addDepartureModalMonth).padStart(2, '0')}`;
                                                        setAddDepartureModalMonth(null);
                                                        await handleSelectTour(t);
                                                        handleAddNewDeparture(t, monthStr);
                                                    }}
                                                    style={{
                                                        padding: '9px 18px',
                                                        borderRadius: '12px',
                                                        border: 'none',
                                                        background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                                                        color: '#ffffff',
                                                        fontSize: '13px',
                                                        fontWeight: '700',
                                                        cursor: 'pointer',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: '6px',
                                                        boxShadow: '0 2px 6px rgba(2, 132, 199, 0.25)',
                                                        whiteSpace: 'nowrap',
                                                        transition: 'all 0.15s'
                                                    }}
                                                    onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 4px 10px rgba(2, 132, 199, 0.35)'; }}
                                                    onMouseLeave={(e) => { e.currentTarget.style.transform = 'none'; e.currentTarget.style.boxShadow = '0 2px 6px rgba(2, 132, 199, 0.25)'; }}
                                                >
                                                    <span>➕</span> Chọn & Mở Đợt Bán
                                                </button>
                                            </div>
                                        );
                                    });
                                })()}
                            </div>

                            {/* MODAL FOOTER */}
                            <div style={{ padding: '14px 24px', background: '#f8fafc', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
                                <button
                                    type="button"
                                    onClick={() => setAddDepartureModalMonth(null)}
                                    style={{
                                        padding: '8px 18px',
                                        background: '#ffffff',
                                        border: '1px solid #cbd5e1',
                                        borderRadius: '10px',
                                        color: '#475569',
                                        fontSize: '13px',
                                        fontWeight: '700',
                                        cursor: 'pointer'
                                    }}
                                >
                                    Đóng
                                </button>
                            </div>
                        </div>
                    </div>
                )}

            </div>
        </div>
    );
};

export default TourOperationalManager;
