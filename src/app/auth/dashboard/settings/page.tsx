'use client';

import { useState, useEffect, useRef } from 'react';
import { Settings, User, Lock, Image as ImageIcon } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { db } from "@/config/firebaseConfig";
import { doc, updateDoc, getDoc } from "firebase/firestore";
import { getStorage, ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";
import Image from "next/image";

const SettingsPage = () => {
  const [activeTab, setActiveTab] = useState('profile');
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
    hospitalName: '',
    hospitalAddress: '',
    hospitalLocation: '',
    hospitalDescription: '',
    hospitalServices: '',
    hospitalEmail: '',
    hospitalWebsite: '',
    hospitalHours: '',
    hospitalImage: null as File | null,
    hospitalImageUrl: ''
  });
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    const fetchUserData = async () => {
      const adminUser = JSON.parse(localStorage.getItem("adminUser") || "{}");
      if (adminUser.hospitalId) {
        try {
          const hospitalDoc = await getDoc(doc(db, "hospitals", adminUser.hospitalId));
          if (hospitalDoc.exists()) {
            const hospitalData = hospitalDoc.data();
            setFormData(prev => ({
              ...prev,
              hospitalName: hospitalData.name || '',
              hospitalAddress: hospitalData.address || '',
              hospitalLocation: hospitalData.location || '',
              hospitalDescription: hospitalData.description || '',
              hospitalServices: hospitalData.services || '',
              hospitalEmail: hospitalData.email || '',
              hospitalWebsite: hospitalData.website || '',
              hospitalHours: hospitalData.hours || '24/7',
              hospitalImageUrl: hospitalData.photoUrls?.[0] || '',
              name: adminUser.name || 'Admin User',
              email: adminUser.email || '',
              phone: adminUser.phone || ''
            }));
          }
        } catch (error) {
          console.error("Error fetching hospital data:", error);
          toast.error('Failed to load hospital data');
        }
      }
    };
    fetchUserData();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    const checked = (e.target as HTMLInputElement).checked;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      
      // Validate file type
      const validTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
      if (!validTypes.includes(file.type)) {
        toast.error('Please select a valid image file (JPEG, PNG, GIF, WEBP)');
        return;
      }
      
      // Validate file size (5MB limit)
      if (file.size > 5 * 1024 * 1024) {
        toast.error('Image size should be less than 5MB');
        return;
      }

      setFormData(prev => ({ ...prev, hospitalImage: file }));
      setUploadError(null);
      
      // Create preview URL
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreviewImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const triggerFileInput = () => {
    fileInputRef.current?.click();
  };

  const uploadImage = async (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const storage = getStorage();
      // Sanitize filename - remove special characters and spaces
      const sanitizedName = file.name
        .replace(/[^\w.-]/g, '_')
        .replace(/\s+/g, '_');
      const storageRef = ref(storage, `hospital-images/${Date.now()}_${sanitizedName}`);
      
      const uploadTask = uploadBytesResumable(storageRef, file);
      
      // Set longer timeout for upload (60 seconds)
      const timeoutDuration = 60000;
      let timeout = setTimeout(() => {
        uploadTask.cancel();
        reject(new Error('Upload timed out after 60 seconds'));
      }, timeoutDuration);

      uploadTask.on('state_changed',
        (snapshot) => {
          clearTimeout(timeout); // Reset timeout on progress
          const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
          setUploadProgress(progress);
          // Reset timeout timer
          timeout = setTimeout(() => {
            uploadTask.cancel();
            reject(new Error('Upload timed out after 60 seconds'));
          }, timeoutDuration);
        },
        (error) => {
          clearTimeout(timeout);
          console.error("Upload error:", error);
          setUploadError(error.message);
          reject(error);
        },
        async () => {
          clearTimeout(timeout);
          try {
            const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
            resolve(downloadURL);
          } catch (error) {
            console.error("Error getting download URL:", error);
            setUploadError('Failed to get image URL after upload');
            reject(error);
          }
        }
      );
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setUploadProgress(0);
    setUploadError(null);

    try {
      const adminUser = JSON.parse(localStorage.getItem("adminUser") || "{}");
      if (!adminUser.hospitalId) {
        throw new Error('Hospital ID not found in local storage');
      }

      let imageUrl = formData.hospitalImageUrl;

      // Upload new image if selected
      if (formData.hospitalImage) {
        try {
          imageUrl = await uploadImage(formData.hospitalImage);
          toast.success('Image uploaded successfully!');
        } catch (uploadError) {
          console.error("Image upload failed:", uploadError);
          toast.error(uploadError instanceof Error ? uploadError.message : 'Failed to upload image');
          // Continue with other updates even if image upload fails
        }
      }

      // Prepare update data
      const updateData = {
        name: formData.hospitalName,
        address: formData.hospitalAddress,
        location: formData.hospitalLocation,
        description: formData.hospitalDescription,
        services: formData.hospitalServices,
        email: formData.hospitalEmail,
        website: formData.hospitalWebsite,
        hours: formData.hospitalHours,
        ...(imageUrl && { photoUrls: [imageUrl] })
      };

      // Update Firestore
      await updateDoc(doc(db, "hospitals", adminUser.hospitalId), updateData);

      // Update localStorage
      const updatedUser = {
        ...adminUser,
        name: formData.name,
        email: formData.email,
        phone: formData.phone,
        hospitalName: formData.hospitalName
      };
      localStorage.setItem("adminUser", JSON.stringify(updatedUser));

      // Update state
      setFormData(prev => ({ 
        ...prev, 
        hospitalImageUrl: imageUrl || prev.hospitalImageUrl,
        hospitalImage: null 
      }));
      setPreviewImage(null);
      
      toast.success('Settings updated successfully!');
    } catch (error) {
      console.error("Error updating hospital:", error);
      toast.error(
        error instanceof Error 
          ? error.message 
          : 'Failed to update settings. Please try again.'
      );
    } finally {
      setLoading(false);
      setUploadProgress(0);
    }
  };

  if (loading && !uploadProgress) {
    return (
      <div className="fixed inset-0 flex justify-center items-center bg-white bg-opacity-75 z-50">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-sky-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-4">
      <h1 className="text-2xl font-bold text-gray-800 mb-6">Settings</h1>
      
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="flex flex-col md:flex-row">
          {/* Sidebar Navigation */}
          <div className="w-full md:w-64 border-b md:border-b-0 md:border-r border-gray-200">
            <nav className="space-y-1 p-4">
              <button
                onClick={() => setActiveTab('profile')}
                className={`flex items-center gap-3 w-full px-4 py-2 text-sm rounded-md ${activeTab === 'profile' ? 'bg-sky-100 text-sky-700' : 'text-gray-700 hover:bg-gray-100'}`}
              >
                <User size={16} />
                Profile
              </button>
              <button
                onClick={() => setActiveTab('security')}
                className={`flex items-center gap-3 w-full px-4 py-2 text-sm rounded-md ${activeTab === 'security' ? 'bg-sky-100 text-sky-700' : 'text-gray-700 hover:bg-gray-100'}`}
              >
                <Lock size={16} />
                Security
              </button>
            </nav>
          </div>
          
          {/* Main Content */}
          <div className="flex-1 p-6">
            {activeTab === 'profile' && (
              <div>
                <h2 className="text-lg font-semibold text-gray-800 mb-4">Profile Information</h2>
                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Hospital Image Upload */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Hospital Logo</label>
                    <div className="flex items-center gap-4">
                      <div 
                        onClick={triggerFileInput}
                        className="w-24 h-24 rounded-md bg-gray-100 border-2 border-dashed border-gray-300 flex items-center justify-center cursor-pointer hover:border-blue-500 transition-colors"
                      >
                        {previewImage ? (
                          <Image
                            src={previewImage}
                            alt="Hospital preview"
                            width={96}
                            height={96}
                            className="w-full h-full object-cover rounded-md"
                          />
                        ) : formData.hospitalImageUrl ? (
                          <Image
                            src={formData.hospitalImageUrl}
                            alt="Current hospital logo"
                            width={96}
                            height={96}
                            className="w-full h-full object-cover rounded-md"
                          />
                        ) : (
                          <div className="text-gray-400 flex flex-col items-center">
                            <ImageIcon size={24} />
                            <span className="text-xs mt-1">Upload logo</span>
                          </div>
                        )}
                      </div>
                      <div className="flex-1">
                        <button
                          type="button"
                          onClick={triggerFileInput}
                          className="w-full px-4 py-2 bg-white border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-sky-500"
                        >
                          Change Image
                        </button>
                        <p className="text-xs text-gray-500 mt-1">Max 5MB (JPEG, PNG, GIF, WEBP)</p>
                      </div>
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleImageChange}
                        accept="image/*"
                        className="hidden"
                      />
                    </div>
                    {loading && formData.hospitalImage && (
                      <div className="w-full mt-2">
                        <div className="w-full bg-gray-200 rounded-full h-2.5">
                          <div 
                            className="bg-blue-600 h-2.5 rounded-full" 
                            style={{ width: `${uploadProgress}%` }}
                          ></div>
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                          {uploadProgress < 100 ? `Uploading: ${Math.round(uploadProgress)}%` : 'Processing...'}
                        </p>
                        {uploadError && (
                          <p className="text-xs text-red-500 mt-1">{uploadError}</p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Hospital Information */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="hospitalName" className="block text-sm font-medium text-gray-700 mb-1">
                        Hospital Name
                      </label>
                      <input
                        type="text"
                        id="hospitalName"
                        name="hospitalName"
                        value={formData.hospitalName}
                        onChange={handleChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                        required
                      />
                    </div>

                    <div>
                      <label htmlFor="hospitalAddress" className="block text-sm font-medium text-gray-700 mb-1">
                        Hospital Address
                      </label>
                      <input
                        type="text"
                        id="hospitalAddress"
                        name="hospitalAddress"
                        value={formData.hospitalAddress}
                        onChange={handleChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                        required
                      />
                    </div>

                    <div>
                      <label htmlFor="hospitalLocation" className="block text-sm font-medium text-gray-700 mb-1">
                        Location (for map)
                      </label>
                      <input
                        type="text"
                        id="hospitalLocation"
                        name="hospitalLocation"
                        value={formData.hospitalLocation}
                        onChange={handleChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>

                    <div>
                      <label htmlFor="hospitalHours" className="block text-sm font-medium text-gray-700 mb-1">
                        Operating Hours
                      </label>
                      <input
                        type="text"
                        id="hospitalHours"
                        name="hospitalHours"
                        value={formData.hospitalHours}
                        onChange={handleChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>

                    <div>
                      <label htmlFor="hospitalServices" className="block text-sm font-medium text-gray-700 mb-1">
                        Services (comma separated)
                      </label>
                      <input
                        type="text"
                        id="hospitalServices"
                        name="hospitalServices"
                        value={formData.hospitalServices}
                        onChange={handleChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>

                    <div>
                      <label htmlFor="hospitalEmail" className="block text-sm font-medium text-gray-700 mb-1">
                        Hospital Email
                      </label>
                      <input
                        type="email"
                        id="hospitalEmail"
                        name="hospitalEmail"
                        value={formData.hospitalEmail}
                        onChange={handleChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>

                    <div>
                      <label htmlFor="hospitalWebsite" className="block text-sm font-medium text-gray-700 mb-1">
                        Hospital Website
                      </label>
                      <input
                        type="url"
                        id="hospitalWebsite"
                        name="hospitalWebsite"
                        value={formData.hospitalWebsite}
                        onChange={handleChange}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="hospitalDescription" className="block text-sm font-medium text-gray-700 mb-1">
                      Hospital Description
                    </label>
                    <textarea
                      id="hospitalDescription"
                      name="hospitalDescription"
                      value={formData.hospitalDescription}
                      onChange={handleChange}
                      rows={3}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>

                  {/* Personal Information */}
                  <div className="pt-4 border-t border-gray-200">
                    <h3 className="text-md font-medium text-gray-800 mb-3">Your Information</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
                          Full Name
                        </label>
                        <input
                          type="text"
                          id="name"
                          name="name"
                          value={formData.name}
                          onChange={handleChange}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                        />
                      </div>
                      
                      <div>
                        <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                          Email Address
                        </label>
                        <input
                          type="email"
                          id="email"
                          name="email"
                          value={formData.email}
                          onChange={handleChange}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                        />
                      </div>
                      
                      <div>
                        <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-1">
                          Phone Number
                        </label>
                        <input
                          type="tel"
                          id="phone"
                          name="phone"
                          value={formData.phone}
                          onChange={handleChange}
                          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                        />
                      </div>
                    </div>
                  </div>
                  
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={loading}
                      className="px-4 py-2 bg-sky-600 text-white rounded-md hover:bg-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {loading ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              </div>
            )}
            
            {activeTab === 'security' && (
              <div>
                <h2 className="text-lg font-semibold text-gray-800 mb-4">Security Settings</h2>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="currentPassword" className="block text-sm font-medium text-gray-700 mb-1">
                      Current Password
                    </label>
                    <input
                      type="password"
                      id="currentPassword"
                      name="currentPassword"
                      value={formData.currentPassword}
                      onChange={handleChange}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>
                  
                  <div>
                    <label htmlFor="newPassword" className="block text-sm font-medium text-gray-700 mb-1">
                      New Password
                    </label>
                    <input
                      type="password"
                      id="newPassword"
                      name="newPassword"
                      value={formData.newPassword}
                      onChange={handleChange}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>
                  
                  <div>
                    <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 mb-1">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      id="confirmPassword"
                      name="confirmPassword"
                      value={formData.confirmPassword}
                      onChange={handleChange}
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                  </div>
                  
                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={loading}
                      className="px-4 py-2 bg-sky-600 text-white rounded-md hover:bg-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Update Password
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsPage;