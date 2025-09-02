export interface Hospital {
  id: string;
  name: string;
  address: string;
  phone: string;
  email: string;
  description?: string;
  photoBase64?: string | null;
  services?: string[];
  website?: string | null;
  hours?: string;
  status?: 'active' | 'inactive';
  createdAt?: string;
  updatedAt?: string;
  adminId?: string;
}