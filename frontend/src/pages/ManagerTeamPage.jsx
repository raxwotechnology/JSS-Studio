import { useQuery } from '@tanstack/react-query';
import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import api from '../api/axios';

export default function ManagerTeamPage() {
    const { data, isLoading } = useQuery({
        queryKey: ['hr-team'],
        queryFn: async () => (await api.get('/hr/team')).data,
    });

    const team = data?.data?.team || [];
    const todayAtt = data?.data?.todayAttendance || [];
    const attMap = new Map(todayAtt.map((a) => [a.employeeId?.toString(), a]));
    const clockedInCount = team.filter((emp) => attMap.has(emp._id?.toString())).length;
    const todayStr = new Date().toLocaleDateString('en-LK');

    const exportSummary = [
        { label: 'Date', value: todayStr },
        { label: 'Team Size', value: team.length },
        { label: 'Clocked In', value: clockedInCount },
        { label: 'Not Clocked In', value: Math.max(0, team.length - clockedInCount) },
    ];
    const exportSections = [{
        title: 'Team Attendance Today',
        headers: ['Code', 'Employee', 'Department', 'Designation', "Today's Status", 'Clock In'],
        rows: team.map((emp) => {
            const att = attMap.get(emp._id?.toString());
            return [
                emp.employeeCode || '',
                `${emp.firstName || ''} ${emp.lastName || ''}`.trim(),
                emp.departmentId?.name || '—',
                emp.designationId?.title || emp.designationId?.name || '—',
                att?.status || 'Not clocked in',
                att?.checkInTime ? new Date(att.checkInTime).toLocaleTimeString('en-LK') : '—',
            ];
        }),
    }];

    return (
        <div className="space-y-6">
            <PageHeader
                title="Team Overview (Manager Portal)"
                description="View employees under your scope and their live attendance status today"
                actions={
                    <ReportExportButtons
                        title="Team Overview & Live Attendance Report"
                        subtitle={`Date: ${todayStr}`}
                        filename={`team-overview-${new Date().toISOString().slice(0, 10)}`}
                        summary={exportSummary}
                        sections={exportSections}
                        orientation="landscape"
                        disabled={team.length === 0}
                    />
                }
            />

            <Card className="overflow-hidden">
                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading team...</div>
                ) : team.length === 0 ? (
                    <div className="py-16 text-center text-gray-500">No team members assigned to your scope.</div>
                ) : (
                    <table className="w-full text-sm">
                        <thead className="bg-gray-50 border-b text-xs uppercase text-gray-500">
                            <tr>
                                <th className="px-4 py-3 text-left">Employee</th>
                                <th className="px-4 py-3 text-left">Department</th>
                                <th className="px-4 py-3 text-left">Designation</th>
                                <th className="px-4 py-3 text-center">Today&apos;s Status</th>
                                <th className="px-4 py-3 text-left">Clock In</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {team.map((emp) => {
                                const att = attMap.get(emp._id?.toString());
                                return (
                                    <tr key={emp._id}>
                                        <td className="px-4 py-3">
                                            <p className="font-semibold text-gray-900">{emp.firstName} {emp.lastName}</p>
                                            <p className="text-xs text-gray-400 tabular-nums">{emp.employeeCode}</p>
                                        </td>
                                        <td className="px-4 py-3">{emp.departmentId?.name || '—'}</td>
                                        <td className="px-4 py-3">{emp.designationId?.title || emp.designationId?.name || '—'}</td>
                                        <td className="px-4 py-3 text-center">
                                            <Badge variant={att ? 'success' : 'default'}>{att?.status || 'Not clocked in'}</Badge>
                                        </td>
                                        <td className="px-4 py-3 text-xs text-gray-600 tabular-nums">
                                            {att?.checkInTime ? new Date(att.checkInTime).toLocaleTimeString('en-LK') : '—'}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </Card>
        </div>
    );
}
