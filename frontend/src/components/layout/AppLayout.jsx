import { useState, useEffect, Suspense } from 'react';
import { Outlet, useLocation, Navigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { useMobile } from '../../hooks/useMobile';
import { canAccessModule, getModuleForPath } from '../../features/users/roleConfig';
import api from '../../api/axios';
import Sidebar from './Sidebar';
import Header from './Header';
import PageLoader from '../ui/PageLoader';

export default function AppLayout() {
    const { user, token, setUser } = useAuthStore();
    const isMobile = useMobile();
    const location = useLocation();
    const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 1024);

    // Refresh current user profile on mount so custom access updates apply after reload
    useEffect(() => {
        if (!token) return;
        let cancelled = false;
        api.get('/auth/me')
            .then((res) => {
                if (!cancelled && res.data?.data) {
                    setUser(res.data.data);
                }
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [token, setUser]);

    // Close sidebar on route change on mobile
    useEffect(() => {
        if (isMobile) {
            setSidebarOpen(false);
        }
    }, [location.pathname, isMobile]);

    // Enforce custom access permissions when navigating directly via URL
    if (user?.useCustomAccess && user?.role !== 'admin') {
        const requiredModule = getModuleForPath(location.pathname);
        if (requiredModule && !canAccessModule(user, requiredModule)) {
            return <Navigate to="/unauthorized" replace />;
        }
    }

    return (
        <div className="relative h-screen flex bg-gray-50 overflow-hidden">
            <Sidebar
                user={user}
                userRole={user?.role}
                isOpen={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
            />
            <div className="flex-1 flex flex-col overflow-hidden min-w-0">
                <Header onToggleSidebar={() => setSidebarOpen((o) => !o)} />
                <main className="relative flex-1 overflow-y-auto p-4 md:p-6">
                    <Suspense fallback={<PageLoader />}>
                        <Outlet />
                    </Suspense>
                </main>
            </div>
        </div>
    );
}
