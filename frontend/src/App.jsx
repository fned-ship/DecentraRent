import { Routes, Route } from 'react-router'
import MainLayout from './layouts/MainLayout.jsx'
import Home from './pages/Home.jsx'
import Properties from './pages/Properties.jsx'
import PropertyDetails from './pages/PropertyDetails.jsx'
import OwnerDashboard from './pages/OwnerDashboard.jsx'
import TenantDashboard from './pages/TenantDashboard.jsx'
import MyAgreements from './pages/MyAgreements.jsx'
import NotFound from './pages/NotFound.jsx'

export default function App() {
  return (
    <Routes>
      <Route element={<MainLayout />}>
        <Route index element={<Home />} />
        <Route path="properties" element={<Properties />} />
        <Route path="properties/:propertyId" element={<PropertyDetails />} />
        <Route path="owner" element={<OwnerDashboard />} />
        <Route path="tenant" element={<TenantDashboard />} />
        <Route path="agreements" element={<MyAgreements />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}