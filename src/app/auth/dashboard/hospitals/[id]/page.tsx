// pages/dashboard/hospitals/[id].tsx OR app/dashboard/hospitals/[id]/page.tsx
'use client';

import { useEffect, useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { fetchHospitalById, updateHospital } from '@/services/hospitalService';
import HospitalForm from '@/components/HospitalForm';
import { Hospital } from '@/types/hospital';

// Create a type that matches what HospitalForm expects
interface HospitalFormData {
  name: string;
  description: string;
}

const EditHospitalPage = () => {
  const [hospital, setHospital] = useState<Hospital | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const router = useRouter();
  const params = useParams();
  const id = params?.id as string;

  useEffect(() => {
    const loadHospital = async () => {
      if (!id) {
        setError('Hospital ID is required');
        setLoading(false);
        return;
      }
      
      try {
        const hospitalData = await fetchHospitalById(id);
        setHospital(hospitalData);
        setError(null);
      } catch (err) {
        console.error('Error fetching hospital:', err);
        setError('Failed to load hospital data');
      } finally {
        setLoading(false);
      }
    };

    loadHospital();
  }, [id]);

  const handleEditHospital = async (formData: HospitalFormData) => {
    try {
      await updateHospital(id, formData);
      router.push('/auth/dashboard/hospitals');
    } catch (err) {
      console.error('Error updating hospital:', err);
      setError('Failed to update hospital');
    }
  };

  if (loading) {
    return (
      <div className="p-6">
        <div className="flex justify-center items-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500"></div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded relative">
          <strong className="font-bold">Error: </strong>
          <span className="block sm:inline">{error}</span>
        </div>
        <button
          onClick={() => router.back()}
          className="mt-4 bg-gray-500 hover:bg-gray-600 text-white px-4 py-2 rounded"
        >
          Go Back
        </button>
      </div>
    );
  }

  if (!hospital) {
    return (
      <div className="p-6">
        <p className="text-red-600">Hospital not found.</p>
        <button
          onClick={() => router.push('/auth/dashboard/hospitals')}
          className="mt-4 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded"
        >
          Back to Hospitals
        </button>
      </div>
    );
  }

  // Prepare the data with default values for HospitalForm
  const formData: HospitalFormData = {
    name: hospital.name || '',
    description: hospital.description || '',
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold mb-6">Edit Hospital</h1>
      {/* FIXED: Pass formData instead of hospital */}
      <HospitalForm initialData={formData} onSubmit={handleEditHospital} />
    </div>
  );
};

export default EditHospitalPage;