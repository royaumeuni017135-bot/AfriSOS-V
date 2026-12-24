import { createContext, useContext } from 'react';

/**
 * Vrai quand une page est ouverte depuis la « page favorite » de la barre du bas :
 * l'en-tête de l'accueil reste affiché, donc la page n'affiche pas le sien.
 * (Ouverte depuis le menu latéral, la valeur est fausse et l'en-tête de la page s'affiche comme avant.)
 */
export const EmbeddedPageContext = createContext<boolean>(false);
export const useEmbeddedPage = () => useContext(EmbeddedPageContext);
