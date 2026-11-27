import { Route, Routes } from 'react-router-dom';
import DisplayPage from './pages/DisplayPage.tsx';
import SetupPage from './pages/SetupPage.tsx';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<DisplayPage />} />
      <Route path="/display" element={<DisplayPage />} />
      <Route path="/setup" element={<SetupPage />} />
      <Route path="/:stationCode" element={<DisplayPage />} />
    </Routes>
  );
}
