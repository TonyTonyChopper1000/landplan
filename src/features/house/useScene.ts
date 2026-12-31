import { useEffect, useMemo, useState } from 'react';
import { styleOf, type HouseStyle } from '@/house/furniture/catalog';
import type { HousePlan } from '@/house/types';
import { loadAssets, type Assets } from '@/scene/house/assets';
import { lampOf, buildMaterials, disposeMaterials, type Materials } from '@/scene/house/materials';
import type { Hour } from '@/scene/house/light';

/** Models, textures and the style's materials, once they have loaded. */
export function useSceneAssets(plan: HousePlan, hour: Hour) {
  const [assets, setAssets] = useState<Assets | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let on = true;
    loadAssets().then(
      (a) => on && setAssets(a),
      () => on && setFailed(true),
    );
    return () => void (on = false);
  }, [turn]);
  const style: HouseStyle = styleOf(plan.decor?.style);
  const mats = useMemo<Materials | null>(
    () => (assets ? buildMaterials(assets, style) : null),
    [assets, style],
  );
  useEffect(() => () => void (mats && disposeMaterials(mats)), [mats]);
  useEffect(() => void (mats && lampOf(mats, hour === 'evening')), [mats, hour]);
  return { assets, mats, style, failed, retry: () => (setFailed(false), setTurn((t) => t + 1)) };
}
