'use client';

import Image from 'next/image'; // Import Next.js Image component

const DashboardPage = () => {
  return (
    <div>
      <p className="text-xl">You&apos;re successfully logged in to the Dashboard.</p>
      <Image 
        src="/watermarkimage.png" 
        width={400} 
        height={0} // Add height (or use layout="responsive" if needed)
        alt="Dashboard watermark"
        style={{ height: 'auto' }} // Optional: maintain aspect ratio
      />
    </div>
  );
};

export default DashboardPage;