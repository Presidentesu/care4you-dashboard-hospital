'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '@/context/authContext';
import Link from 'next/link';
import {
  Home,
  Users,
  Calendar,
  FileText,
  Settings,
  LogOut,
  Menu,
  X,
  Bell,
  ChevronDown
} from 'lucide-react';

const RootLayout = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAdminAuth();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [currentHospital, setCurrentHospital] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const adminUser = JSON.parse(localStorage.getItem("adminUser") || "{}");
      if (adminUser.hospitalName) {
        setCurrentHospital(adminUser.hospitalName);
      }
    }
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <span className="text-sky-600 font-semibold">Loading...</span>
      </div>
    );
  }

  if (!user) {
    router.push('/');
    return null;
  }

  return (
    <html lang="en">
      <body className="bg-sky-50 font-sans">
        <div className="flex h-screen overflow-hidden">
          {/* Sidebar - Mobile Toggle */}
          <div
            className={`fixed z-40 md:relative top-0 left-0 h-full bg-[#00b4d8] w-64 shadow-lg border-r border-gray-200 p-6 flex flex-col justify-between transform ${
              sidebarOpen ? 'translate-x-0' : '-translate-x-full'
            } md:translate-x-0 transition-transform duration-300 ease-in-out`}
          >
            <div>
              <div className="flex justify-between items-center mb-10 md:hidden">
                <h2 className="text-xl font-bold text-white"> <img src="../../public/watermarkimage.png" width={10} height={10} alt="" />Care4You</h2>
                <button onClick={() => setSidebarOpen(false)}>
                  <X size={24} className="text-white" />
                </button>
              </div>
              <h2 className="hidden md:block text-2xl font-bold text-white mb-10"> <img src="/watermarkimage.png" width={50} height={50} alt="" />Care4You</h2>
              
              {/* Notifications Dropdown */}
              <div className="mb-6 relative">
                <button 
                  className="flex items-center gap-2 text-white hover:bg-white/10 w-full p-2 rounded-md transition-all duration-200"
                  onClick={() => setShowNotifications(!showNotifications)}
                >
                  <Bell size={18} />
                  <span className="font-medium">Notifications</span>
                  <ChevronDown 
                    size={16} 
                    className={`transition-transform duration-200 ${showNotifications ? 'rotate-180' : ''}`}
                  />
                </button>
                
                {/* Dropdown Content */}
                {showNotifications && (
                  <div className="mt-2 p-3 bg-white/10 rounded-lg space-y-3 animate-fadeIn">
                    <div className="flex items-center gap-2">
                    <input 
                      type="checkbox" 
                      id="alert-new-appointment" 
                      defaultChecked
                      className="w-4 h-4 rounded border-white/50 bg-white/10 focus:ring-0"
                    />
                    <label htmlFor="alert-new-appointment" className="text-white text-sm">
                      New appointment booked
                    </label>
                  </div>

                    <div className="flex items-center gap-2">
                    <input 
                      type="checkbox" 
                      id="alert-payment-received" 
                      defaultChecked
                      className="w-4 h-4 rounded border-white/50 bg-white/10 focus:ring-0"
                    />
                    <label htmlFor="alert-payment-received" className="text-white text-sm">
                      Payment received
                    </label>
                  </div>

                     <div className="flex items-center gap-2">
                    <input 
                      type="checkbox" 
                      id="alert-appointments-soon" 
                      defaultChecked
                      className="w-4 h-4 rounded border-white/50 bg-white/10 focus:ring-0"
                    />
                    <label htmlFor="alert-appointments-soon" className="text-white text-sm">
                      Appointments starting soon
                    </label>
                  </div>
                  </div>
                )}
              </div>

              <nav className="space-y-2">
                <SidebarLink href="/auth/dashboard/appointments" icon={<Home size={20} />} label="Dashboard" white />
                <SidebarLink href="/auth/dashboard/createAppointment" icon={<Users size={20} />} label="Create Appointment" white />
                <SidebarLink href="/auth/dashboard/settings" icon={<Settings size={20} />} label="Settings" white />
                <div>
                  <button
                    className="flex items-center gap-2 text-red-100 hover:text-red-200 font-medium"
                    onClick={() => {
                      localStorage.removeItem('adminUser');
                      router.push('/');
                    }}
                  >
                    <LogOut size={18} />
                    Logout
                  </button>
                </div>
              </nav>
            </div>
          </div>
          
          {/* Main Content */}
          <div className="flex-1 flex flex-col">
            {/* Top Navbar */}
            <header className="bg-white border-b border-gray-200 px-4 py-4 shadow-sm flex items-center justify-between md:px-6">
              <div className="flex items-center gap-4">
                {/* Hamburger for mobile */}
                <button
                  className="md:hidden text-sky-600"
                  onClick={() => setSidebarOpen(!sidebarOpen)}
                >
                  <Menu size={24} />
                </button>
                <h1 className="text-xl md:text-2xl font-bold text-gray-800">
                  Welcome, <span className="text-red-400">{currentHospital}</span> Admin
                </h1>
              </div>
              <span className="text-sm text-gray-500">{user?.phone}</span>
            </header>

            {/* Page Content */}
            <main className="flex-1 overflow-y-auto p-4 md:p-6">{children}</main>

            {/* Footer */}
            <footer className="bg-white border-t border-gray-200 p-4 text-sm text-gray-500 flex flex-col md:flex-row justify-between items-center gap-2">
              <span>© 2025 Hospital Management System</span>
              <div className="space-x-3">
                <Link href="/privacy" className="hover:underline">
                  Privacy Policy
                </Link>
                <Link href="/terms" className="hover:underline">
                  Terms & Conditions
                </Link>
              </div>
            </footer>
          </div>
        </div>
      </body>
    </html>
  );
};

const SidebarLink = ({
  href,
  icon,
  label,
  white = false,
}:{
  href: string;
  icon: React.ReactNode;
  label: string;
  white?: boolean;
}) => (
  <Link
    href={href}
    className={`flex items-center gap-3 ${
      white ? 'text-white hover:bg-white/10' : 'text-gray-700 hover:bg-sky-100'
    } px-4 py-2 rounded-md transition-all duration-200`}
  >
    {icon}
    <span>{label}</span>
  </Link>
);

export default RootLayout;