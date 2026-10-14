import { BusinessMember, Vehicle, Fleet } from '../types';

export function escapeCSVCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  let str = String(value);

  // Si la valeur, après suppression des espaces de début, commence par = + - @ tabulation ou retour chariot, préfixer d'une apostrophe
  const trimmedLeading = str.replace(/^ +/, '');
  if (/^[=+\-@\t\r]/.test(trimmedLeading)) {
    str = "'" + str;
  }

  // Remplacer les retours à la ligne internes par un espace
  const hasNewline = /[\r\n]/.test(str);
  str = str.replace(/\r\n|\r|\n/g, ' ');

  // Remplacer chaque guillemet par deux guillemets
  str = str.replace(/"/g, '""');

  // Entourer de guillemets toute cellule contenant ; " ou un retour à la ligne
  if (str.includes(';') || str.includes('"') || hasNewline) {
    str = `"${str}"`;
  }

  return str;
}

export function exportProDataToCSV(
  businessName: string,
  members: BusinessMember[],
  vehicles: Vehicle[],
  fleets: Fleet[]
) {
  const BOM = '\uFEFF';
  const delimiter = ';';
  
  // Header
  let csvContent = [
    escapeCSVCell('Type'),
    escapeCSVCell('Nom/Désignation'),
    escapeCSVCell('Rôle/Modèle'),
    escapeCSVCell('Email/Immatriculation'),
    escapeCSVCell('Flotte')
  ].join(delimiter) + '\r\n';

  // Members
  members.forEach(m => {
    csvContent += [
      escapeCSVCell('Membre'),
      escapeCSVCell(m.name),
      escapeCSVCell(m.role),
      escapeCSVCell(m.email),
      escapeCSVCell('-')
    ].join(delimiter) + '\r\n';
  });

  // Vehicles
  vehicles.forEach(v => {
    const fleet = fleets.find(f => f.id === v.fleetId)?.name || 'Inconnue';
    csvContent += [
      escapeCSVCell('Véhicule'),
      escapeCSVCell(v.name),
      escapeCSVCell(v.type),
      escapeCSVCell(v.registration || '-'),
      escapeCSVCell(fleet)
    ].join(delimiter) + '\r\n';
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
