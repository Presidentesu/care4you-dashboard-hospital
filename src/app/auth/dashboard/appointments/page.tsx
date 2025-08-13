'use client';

import { useEffect, useState } from "react";
import { db } from "@/config/firebaseConfig";
import { collection, getDocs, query, where, or, deleteDoc, doc, updateDoc } from "firebase/firestore";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { format, addHours } from "date-fns";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "react-hot-toast";

// Configuration for capacity control
const CAPACITY_CONFIG = {
  maxPatientsPerHour: 10, // Maximum patients allowed per hour
  operatingHours: 'open 24 Hours',
};

type Appointment = {
  id: string;
  fullName?: string;
  email?: string;
  phoneNumber?: string;
  hospitalName?: string;
  hospitalID?: string;
  app_date?: string;
  app_time?: string;
  address?: string;
  description?: string;
  status?: 'pending' | 'confirmed' | 'rejected';
  paymentId?: string;
  rejectionReason?: string;
};

export default function AppointmentsPage() {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [filteredAppointments, setFilteredAppointments] = useState<Appointment[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'confirmed' | 'rejected'>('all');
  const [currentHospital, setCurrentHospital] = useState("");
  const [previousHospitalNames, setPreviousHospitalNames] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [capacityData, setCapacityData] = useState<{timeSlot: string; count: number}[]>([]);

  useEffect(() => {
    const handleStorageChange = () => {
      const adminUser = JSON.parse(localStorage.getItem("adminUser") || "{}");
      if (adminUser.hospitalName && adminUser.hospitalName !== currentHospital) {
        // Store the previous hospital name before updating
        if (currentHospital) {
          setPreviousHospitalNames(prev => [...prev, currentHospital]);
        }
        setCurrentHospital(adminUser.hospitalName);
        fetchAppointments([adminUser.hospitalName, ...previousHospitalNames]);
      }
    };

    // Initial load
    const adminUser = JSON.parse(localStorage.getItem("adminUser") || "{}");
    if (adminUser.hospitalName) {
      setCurrentHospital(adminUser.hospitalName);
      fetchAppointments([adminUser.hospitalName]);
    }

    // Listen for changes to localStorage
    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [currentHospital, previousHospitalNames]);

  // Apply filter when statusFilter or appointments change
  useEffect(() => {
    if (statusFilter === 'all') {
      setFilteredAppointments(appointments);
    } else {
      setFilteredAppointments(appointments.filter(app => app.status === statusFilter));
    }
  }, [statusFilter, appointments]);

  // Calculate capacity for each time slot
  const calculateCapacity = (appointments: Appointment[]) => {
    const capacityMap: Record<string, number> = {};
    
    appointments.forEach(app => {
      if (app.app_date && app.app_time && app.status === 'confirmed') {
        const timeSlot = `${app.app_date}T${app.app_time}:00`;
        capacityMap[timeSlot] = (capacityMap[timeSlot] || 0) + 1;
      }
    });
    
    const capacityArray = Object.entries(capacityMap).map(([timeSlot, count]) => ({
      timeSlot,
      count
    }));
    
    setCapacityData(capacityArray);
  };

  const fetchAppointments = async (hospitalNames: string[]) => {
    try {
      setLoading(true);
      
      // If no hospital names provided, return empty array
      if (hospitalNames.length === 0) {
        setAppointments([]);
        setFilteredAppointments([]);
        setCapacityData([]);
        return;
      }

      // Create query for all hospital names
      const q = query(
        collection(db, "appointments"),
        or(...hospitalNames.map(name => where("hospitalName", "==", name)))
      );

      const snapshot = await getDocs(q);
      const data: Appointment[] = snapshot.docs.map((doc) => ({ 
        id: doc.id, 
        ...(doc.data() as Omit<Appointment, 'id'>),
        status: (doc.data() as any).status || 'pending'
      }));
      
      // Sort appointments by date and time
      data.sort((a, b) => {
        const dateA = new Date(`${a.app_date}T${a.app_time || '00:00'}`);
        const dateB = new Date(`${b.app_date}T${b.app_time || '00:00'}`);
        return dateA.getTime() - dateB.getTime();
      });
      
      setAppointments(data);
      setFilteredAppointments(data);
      calculateCapacity(data);
    } catch (error) {
      console.error("Error fetching appointments:", error);
      toast.error("Failed to fetch appointments");
    } finally {
      setLoading(false);
    }
  };

  const checkCapacity = (date: string, time: string): { available: boolean; nextAvailable?: string } => {
    const timeSlot = `${date}T${time}:00`;
    const slotCount = capacityData.find(slot => slot.timeSlot === timeSlot)?.count || 0;
    
    if (slotCount >= CAPACITY_CONFIG.maxPatientsPerHour) {
      // Find next available slot
      const currentDate = new Date(timeSlot);
      let nextDate = new Date(currentDate);
      
      // Check next hours in the same day
      for (let i = 1; i <= 24; i++) {
        nextDate = addHours(currentDate, i);
        const nextTimeSlot = format(nextDate, "yyyy-MM-dd'T'HH:mm:ss");
        const nextSlotCount = capacityData.find(slot => slot.timeSlot === nextTimeSlot)?.count || 0;
        
        if (nextSlotCount < CAPACITY_CONFIG.maxPatientsPerHour) {
          return {
            available: false,
            nextAvailable: format(nextDate, "yyyy-MM-dd HH:mm")
          };
        }
      }
      
      // If no slots available today, suggest tomorrow
      const tomorrow = new Date(currentDate);
      tomorrow.setDate(tomorrow.getDate() + 1);
      
      return {
        available: false,
        nextAvailable: format(tomorrow, "yyyy-MM-dd HH:mm")
      };
    }
    
    return { available: true };
  };

  const confirmAppointment = async (appointmentId: string) => {
    const appointment = appointments.find(app => app.id === appointmentId);
    if (!appointment) return;
    
    if (appointment.app_date && appointment.app_time) {
      const capacityCheck = checkCapacity(appointment.app_date, appointment.app_time);
      
      if (!capacityCheck.available) {
        const confirmReject = confirm(
          `This time slot is full. Next available slot is ${capacityCheck.nextAvailable}. Reject this appointment?`
        );
        
        if (confirmReject) {
          try {
            await updateDoc(doc(db, "appointments", appointmentId), {
              status: "rejected",
              rejectionReason: `Time slot full. Next available: ${capacityCheck.nextAvailable}`
            });
            fetchAppointments([currentHospital, ...previousHospitalNames]);
            toast.error("Appointment rejected due to capacity limits");
          } catch (error) {
            console.error("Error rejecting appointment:", error);
            toast.error("Failed to reject appointment");
          }
        }
        return;
      }
    }
    
    if (confirm("Mark this appointment as confirmed?")) {
      try {
        await updateDoc(doc(db, "appointments", appointmentId), {
          status: "confirmed",
          confirmedAt: new Date().toISOString()
        });
        fetchAppointments([currentHospital, ...previousHospitalNames]);
        toast.success("Appointment confirmed successfully!");
      } catch (error) {
        console.error("Error confirming appointment:", error);
        toast.error("Failed to confirm appointment");
      }
    }
  };

  const rejectAppointment = async (appointmentId: string) => {
    const reason = prompt("Please enter the reason for rejection:");
    if (reason) {
      try {
        await updateDoc(doc(db, "appointments", appointmentId), {
          status: "rejected",
          rejectionReason: reason
        });
        fetchAppointments([currentHospital, ...previousHospitalNames]);
        toast.success("Appointment rejected successfully!");
      } catch (error) {
        console.error("Error rejecting appointment:", error);
        toast.error("Failed to reject appointment");
      }
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm("Are you sure you want to delete this appointment?")) {
      try {
        await deleteDoc(doc(db, "appointments", id));
        fetchAppointments([currentHospital, ...previousHospitalNames]);
        toast.success("Appointment deleted successfully!");
      } catch (error) {
        console.error("Error deleting appointment:", error);
        toast.error("Failed to delete appointment");
      }
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="flex justify-center items-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-800">
          Appointments for {currentHospital}
          {previousHospitalNames.length > 0 && (
            <span className="text-sm text-gray-500 ml-2">
              (including {previousHospitalNames.join(", ")})
            </span>
          )}
        </h1>
        <p className="text-gray-600 mt-2">
          {filteredAppointments.length} {statusFilter === 'all' ? '' : statusFilter} 
          appointment{filteredAppointments.length !== 1 ? 's' : ''}
        </p>
        {/* <div className="mt-4 p-4 bg-blue-50 rounded-lg">
          <h2 className="font-medium text-blue-800">Capacity Information</h2>
          <p className="text-sm text-blue-600">
            Maximum <b>{CAPACITY_CONFIG.maxPatientsPerHour} patients</b> per hour. <br /> 
            Operating hours: <b>{CAPACITY_CONFIG.operatingHours}</b>
          </p>
        </div> */}
      </div>

      {/* Filter Section */}
      <div className="mb-6 flex justify-between items-center bg-white">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-gray-700">Filter by status:</span>
          <Select 
            value={statusFilter}
            onValueChange={(value: 'all' | 'pending' | 'confirmed' | 'rejected') => setStatusFilter(value)}
          >
            <SelectTrigger className="w-[180px]">
              <SelectValue placeholder="Select status" />
            </SelectTrigger>
            <SelectContent className="bg-white">
              <SelectItem value="all">All Appointments</SelectItem>
              <SelectItem value="pending">Pending Payment</SelectItem>
              <SelectItem value="confirmed">Confirmed</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {filteredAppointments.length === 0 ? (
        <div className="text-center py-12 border-2 border-dashed border-gray-200 rounded-lg">
          <p className="text-gray-500 text-lg">
            {statusFilter === 'all' 
              ? "No appointments scheduled" 
              : `No ${statusFilter} appointments`}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredAppointments.map((appointment) => (
            <Card key={appointment.id} className={`hover:shadow-md transition-shadow border-l-4 ${
              appointment.status === 'confirmed' 
                ? 'border-green-500' 
                : appointment.status === 'rejected'
                  ? 'border-red-500'
                  : 'border-yellow-500'
            }`}>
              <CardContent className="p-6">
                <div className="flex flex-col md:flex-row md:justify-between md:items-start gap-4">
                  <div className="space-y-2 flex-1">
                    <div className="flex items-center gap-3">
                      <h3 className="text-xl font-bold text-gray-800">
                        {appointment.fullName}
                      </h3>
                      <span className={`text-sm px-3 py-1 rounded-full ${
                        appointment.status === 'confirmed' 
                          ? 'bg-green-100 text-green-800' 
                          : appointment.status === 'rejected'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-yellow-100 text-yellow-800'
                      }`}>
                        {appointment.status === 'confirmed' 
                          ? 'Confirmed' 
                          : appointment.status === 'rejected'
                            ? 'Rejected'
                            : 'Pending Payment'}
                      </span>
                      <span className="bg-blue-100 text-blue-800 text-sm px-3 py-1 rounded-full">
                        {appointment.app_time || "No time set"}
                      </span>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      <p className="text-gray-600">
                        <span className="font-medium">Email:</span> {appointment.email}
                      </p>
                      <p className="text-gray-600">
                        <span className="font-medium">Phone:</span> {appointment.phoneNumber}
                      </p>
                    </div>
                    
                    <div className="mt-3">
                      <p className="text-lg font-semibold text-gray-700">
                        {appointment.app_date ? format(new Date(appointment.app_date), "EEEE, MMMM do yyyy") : "No date set"}
                      </p>
                    </div>
                    
                    {appointment.address && (
                      <p className="text-gray-600">
                        <span className="font-medium">Address:</span> {appointment.address}
                      </p>
                    )}
                    
                    {appointment.rejectionReason && (
                      <div className="mt-2 pt-2 border-t border-gray-200">
                        <p className="text-red-600">
                          <span className="font-medium">Rejection Reason:</span> {appointment.rejectionReason}
                        </p>
                      </div>
                    )}
                    
                    {appointment.description && (
                      <div className="mt-3 pt-3 border-t border-gray-200">
                        <p className="text-gray-700">
                          <span className="font-medium">Notes:</span> {appointment.description}
                        </p>
                      </div>
                    )}
                  </div>
                  
                  <div className="flex flex-col sm:flex-row md:flex-col gap-2 justify-end">
                    {appointment.status === 'pending' && (
                      <>
                        <Button 
                          variant="default" 
                          onClick={() => confirmAppointment(appointment.id)}
                          className="bg-green-600 hover:bg-green-700 text-white w-full"
                        >
                          Confirm Payment
                        </Button>
                      {/*}  <Button 
                          variant="destructive" 
                          onClick={() => rejectAppointment(appointment.id)}
                          className="w-full"
                        >
                          Reject
                        </Button>*/}
                      </>
                    )}
                    {appointment.status !== 'pending' && (
                      <Button 
                        variant="destructive" 
                        onClick={() => handleDelete(appointment.id)}
                        className="w-full"
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}