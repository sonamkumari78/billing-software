import { useEffect, useState } from 'react';
import api from '../api/axios';

let catalogue = null; // one download for the whole app

export function getFontCatalogue() {
  if (!catalogue) {
    catalogue = api.get('/public/fonts')
      .then((res) => res.data.data)
      .catch(() => { catalogue = null; return []; });
  }
  return catalogue;
}

export function useFontCatalogue() {
  const [fonts, setFonts] = useState([]);
  useEffect(() => {
    let alive = true;
    getFontCatalogue().then((list) => { if (alive) setFonts(list); });
    return () => { alive = false; };
  }, []);
  return fonts;
}