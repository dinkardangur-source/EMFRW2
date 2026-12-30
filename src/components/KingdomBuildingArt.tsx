import type { KingdomLandmarkId } from '../game/types';
import { KINGDOM_BUILDING_ART } from './kingdomBuildingArtData';
type ArtId=KingdomLandmarkId|'barracks';
export function KingdomBuildingArt({id,level,className='',compact=false}:{id:ArtId;level?:number;className?:string;compact?:boolean}) {
  return <div className={`royal-building-art ${compact?'royal-building-thumb':''} ${className}`}>
    <img src={KINGDOM_BUILDING_ART[id]} alt="" draggable={false} className="royal-building-image" />
    {typeof level==='number' && <span className="royal-building-level">LEVEL {level}</span>}
  </div>;
}
