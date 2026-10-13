import { BusinessMember, Vehicle, Fleet } from '../types';

export function exportProDataToCSV(
  businessName: string,
  members: BusinessMember[],
  vehicles: Vehicle[],
  fleets: Fleet[]
) {
  const BOM = '\uFEFF';
  const delimiter = ';';
  
  // Header
  let csvContent = `Type${delimiter}Nom/Désignation${delimiter}Rôle/Modèle${delimiter}Email/Immatriculation${delimiter}Flotte\n`;

  // Members
  members.forEach(m => {
    csvContent += `Membre${delimiter}${m.name}${delimiter}${m.role}${delimiter}${m.email}${delimiter}-\n`;
  });

  // Vehicles
  vehicles.forEach(v => {
    const fleet = fleets.find(f => f.id === v.fleetId)?.name || 'Inconnue';
    csvContent += `Véhicule${delimiter}${v.name}${delimiter}${v.type}${delimiter}${v.registration || '-'}${delimiter}${fleet}\n`;
  });

  const blob = new Blob([BOM + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  const date = new Date().toISOString().split('T')[0];
  link.setAttribute('download', `AfriSOS_Export_${businessName.replace(/\s+/g, '_')}_${date}.csv`);
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
