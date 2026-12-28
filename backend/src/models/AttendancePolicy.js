import mongoose from 'mongoose';

const attendancePolicySchema = new mongoose.Schema(
    {
        name: { type: String, required: true, trim: true },
        employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
        departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', default: null },
        workStartTime: { type: String, default: '08:30' }, // HH:mm
        workEndTime: { type: String, default: '17:30' },   // HH:mm
        expectedDailyHours: { type: Number, default: 8 },
        lateGraceMinutes: { type: Number, default: 15 },
        halfDayThresholdHours: { type: Number, default: 4 },
        overtimeEligible: { type: Boolean, default: true },
        overtimeRateMultiplier: { type: Number, default: 1.5, min: 0 }, // e.g. 1.5x basic hourly rate
        overtimeRatePerHour: { type: Number, default: 0, min: 0 }, // optional fixed override LKR/hr
        lateDeductionType: {
            type: String,
            enum: ['proportional', 'per_day', 'none'],
            default: 'proportional',
        },
        latePenaltyDeductionPerDay: { type: Number, default: 0 },
        absentDeductionPerDay: { type: Number, default: 0 },
        isDefault: { type: Boolean, default: false },
        isActive: { type: Boolean, default: true },
    },
    { timestamps: true }
);

const AttendancePolicy = mongoose.model('AttendancePolicy', attendancePolicySchema);
export default AttendancePolicy;
