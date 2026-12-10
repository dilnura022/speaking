'use client';

import Header from '@/components/Header';
import Hero from '@/components/Hero';
import AuthSection from '@/components/AuthSection';
import TrainSection from '@/components/TrainSection';
import ProgressSection from '@/components/ProgressSection';
import AiSection from '@/components/AiSection';
import WhySection from '@/components/WhySection';
import HowSection from '@/components/HowSection';
import PricingSection from '@/components/PricingSection';
import PayModal from '@/components/PayModal';
import Footer from '@/components/Footer';
import Reveal from '@/components/Reveal';
import AdminDashboard from '@/components/AdminDashboard';
import { useApp } from '@/context/AppContext';
function MainContent(){ const {me}=useApp(); if(me?.admin) return <AdminDashboard/>; return <>
      <Header /><main id="top"><Hero /><AuthSection /><TrainSection /><ProgressSection /><AiSection /><WhySection /><HowSection /><PricingSection /></main><PayModal /><Footer /><Reveal />
    </>; }

export default function Page() {
  return (
  <MainContent />
  );
}
