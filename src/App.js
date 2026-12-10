
import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import Login from './pages/Login';
import Perfil from './pages/Perfil';
import Admin from './pages/Admin';
import WaterSurveyForm from './pages/WaterSurveyForm';
import FichaCiudadano from './pages/FichaCiudadano';
import AgregarCiudadano from './pages/AgregarCiudadano';
import Coordinador from './pages/Coordinador';
import CoordinadorAlterno from './pages/CoordinadorAlterno';
import MeniAdmin from './pages/MenuAdmin';
import Territorio from './admin/Territorio';
import AgregarCiudadanoRS from './pages/AgregarCiudadanoRS';
import Enlace from './pages/Enlace';
import AgregarCiudadanoSP from './pages/AgregarCiudadanoSP';
import FichaCiudadanoEdit from './pages/FichaCiudadanoEdit';
import SubirEvidencias from './pages/SubirEvidencias';
// import Movilizadores from './pages/Movilizadores';
import AgregarCiudadanoCP from './pages/AgregarCiudadanoCP';
import TableroBoard from './admin/TableroBoard';
import SolicitudesAdmin from './admin/SolicitudesAdmin';
import ReportePoligonos from './admin/ReportePoligonos';
import ExcelDownloader from './admin/ExcelDownloader';
import ProgramasSociales from './admin/ProgramasSociales';
import Actividades from './admin/Actividades';
import ReporteCertificados from './admin/ReporteCertificados';
import Apoyos from './pages/Apoyos';
import RegistroCertificadoMedico from './pages/RegistroCertificadoMedico';
import RegistroApoyos from './pages/RegistroApoyos';
import ReagendarCertificado from './pages/ReagendarCertificado';
import CheckInCertificado from './pages/CheckInCertificado';
import MapaEdomex from './admin/MapaEdomex';
import MercadoControl from './admin/MercadoControl';
import VisorConsultor from './pages/VisorConsultor';
import SolicitudesApoyos from './admin/SolicitudesApoyos';
import ReporteMercado from './admin/ReporteMercado';
import EditorFracciones from './admin/EditorFracciones';
import ImportarMercadoCSV from './admin/ImportarMercadoCSV';
import Mensajeria from './admin/Mensajeria';
import MoviladoresGestion from './admin/MoviladoresGestion';
import SubirEvidenciaActividad from './pages/SubirEvidenciaActividad';
import ControlMGS from './admin/ControlMGS';
import DefensaVoto from './admin/DefensaVoto';
import RecuperarApoyos from './admin/RecuperarApoyos';
import TerritorialMapEntry from './componentes/TerritorialMapEntry';
import Brigadeo from './admin/Brigadeo';
import VisorBrigada from './pages/VisorBrigada';

// Componente para proteger rutas privadas
const PrivateRoute = ({ children }) => {
  const userStr = sessionStorage.getItem('user');
  const location = useLocation();

  if (!userStr) return <Navigate to="/" />;

  try {
    const user = JSON.parse(userStr);
    const puesto = user?.puesto?.toLowerCase();
    // Rol captura: acceso exclusivo al formulario de movilizadores
    if (puesto === 'captura' && location.pathname !== '/captura') {
      return <Navigate to="/captura" replace />;
    }
  } catch (_) {
    // sesión corrupta → forzar login
    return <Navigate to="/" />;
  }

  return children;
};

function App() {
  return (
    <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/" element={<Login />} />

        {/* Visor territorial — cargo consultor, solo lectura */}
        <Route path="/visor" element={<PrivateRoute><VisorConsultor /></PrivateRoute>} />

        {/* Visor público de brigada: sin login a propósito */}
        <Route path="/brigada/:slug" element={<VisorBrigada />} />

        {/* Registro público de evidencias de actividades: sin login a propósito */}
        <Route path="/evidencia-actividad/:actividadId" element={<SubirEvidenciaActividad />} />

        {/* Registro público de apoyos sociales: sin login a propósito */}
        <Route path="/registro-apoyos" element={<RegistroApoyos />} />
        <Route path="/registro-apoyos/:slug" element={<RegistroApoyos />} />

        {/* Registro público del beneficio de Certificado Médico: sin login a propósito */}
        <Route path="/registro-certificado-medico" element={<RegistroCertificadoMedico />} />
        <Route path="/registro-certificado-medico/reagendar" element={<ReagendarCertificado />} />
        <Route path="/registro-certificado-medico/checkin" element={<CheckInCertificado />} />
        {/* <Route path="/movilizadores" element={<Movilizadores />} /> */}

        {/* Rutas protegidas */}
        <Route path="/admin" element={<PrivateRoute><Admin /></PrivateRoute>} />
        <Route path="/territorio" element={<PrivateRoute><Territorio /></PrivateRoute>} />
        <Route path="/tablero" element={<PrivateRoute><TerritorialMapEntry><TableroBoard /></TerritorialMapEntry></PrivateRoute>} />
        <Route path="/solicitudes" element={<PrivateRoute><SolicitudesAdmin /></PrivateRoute>} />
        <Route path="/admin/reporte" element={<PrivateRoute><ReportePoligonos /></PrivateRoute>} />
        <Route path="/admin/base" element={<PrivateRoute><ExcelDownloader /></PrivateRoute>} />
        <Route path="/admin/programas" element={<PrivateRoute><ProgramasSociales /></PrivateRoute>} />
        <Route path="/admin/actividades" element={<PrivateRoute><Actividades /></PrivateRoute>} />
        <Route path="/admin/certificados" element={<PrivateRoute><ReporteCertificados /></PrivateRoute>} />
        <Route path="/admin/mapa-edomex" element={<PrivateRoute><TerritorialMapEntry><MapaEdomex /></TerritorialMapEntry></PrivateRoute>} />
        <Route path="/admin/mercado" element={<PrivateRoute><MercadoControl /></PrivateRoute>} />
        <Route path="/admin/solicitudes-apoyos" element={<PrivateRoute><SolicitudesApoyos /></PrivateRoute>} />
        <Route path="/admin/reporte-mercado" element={<PrivateRoute><ReporteMercado /></PrivateRoute>} />
        <Route path="/admin/importar-mercado" element={<PrivateRoute><ImportarMercadoCSV /></PrivateRoute>} />
        <Route path="/admin/fracciones" element={<PrivateRoute><EditorFracciones /></PrivateRoute>} />
        <Route path="/admin/mensajeria" element={<PrivateRoute><Mensajeria /></PrivateRoute>} />
        <Route path="/admin/movilizadores" element={<PrivateRoute><MoviladoresGestion /></PrivateRoute>} />
        <Route path="/captura" element={<PrivateRoute><MoviladoresGestion /></PrivateRoute>} />
        <Route path="/admin/control-mgs" element={<PrivateRoute><ControlMGS /></PrivateRoute>} />
        <Route path="/admin/defensa-voto" element={<PrivateRoute><DefensaVoto /></PrivateRoute>} />
        <Route path="/admin/recuperar-apoyos" element={<PrivateRoute><RecuperarApoyos /></PrivateRoute>} />
        <Route path="/admin/brigadeo" element={<PrivateRoute><Brigadeo /></PrivateRoute>} />
        <Route path="/admin/agregar-sm" element={<PrivateRoute><AgregarCiudadanoCP /></PrivateRoute>} />
        <Route path="/apoyos/:usuario" element={<PrivateRoute><Apoyos /></PrivateRoute>} />
        <Route path="/menu/:usuario" element={<PrivateRoute><MeniAdmin /></PrivateRoute>} />
        <Route path="/perfil/:usuario" element={<PrivateRoute><Perfil /></PrivateRoute>} />
        <Route path="/enlace/:usuario" element={<PrivateRoute><Enlace /></PrivateRoute>} />
        <Route path="/coordinador/:usuario" element={<PrivateRoute><Coordinador /></PrivateRoute>} />
        <Route path="/alterno/:usuario" element={<PrivateRoute><CoordinadorAlterno /></PrivateRoute>} />
        <Route path="/coordinador/agregar/:usuario" element={<PrivateRoute><AgregarCiudadanoCP /></PrivateRoute>} />
        <Route path="/reporte/:usuario" element={<PrivateRoute><WaterSurveyForm /></PrivateRoute>} />
        <Route path="/ciudadano/:id" element={<PrivateRoute><FichaCiudadano /></PrivateRoute>} />
        <Route path="/ciudadanoE/:id" element={<PrivateRoute><FichaCiudadanoEdit /></PrivateRoute>} />
        <Route path="/agregar" element={<PrivateRoute><AgregarCiudadano /></PrivateRoute>} />
        <Route path="/subir-evidencias/:id" element={<PrivateRoute><SubirEvidencias /></PrivateRoute>} />
        <Route path="/seccional/agregar/:usuario" element={<PrivateRoute><AgregarCiudadanoRS /></PrivateRoute>} />
        <Route path="/enlace/agregar/:usuario" element={<PrivateRoute><AgregarCiudadanoSP /></PrivateRoute>} />
      </Routes>
    </Router>
  );
}

export default App;
