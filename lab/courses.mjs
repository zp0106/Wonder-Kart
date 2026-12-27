// Shared by the room simulator and the browser. Keep DOM and media imports out.
import {track, bay, ranch, harbor,canyon,oasis} from './track.mjs'
export const courses={grass:track,ranch,bay,harbor,canyon,oasis}
export const series={
  meadow:{name:'草原系列',music:'race',color:'#159261'},
  coast:{name:'海滨系列',music:'coast',color:'#036ab5'},
  desert:{name:'沙漠系列',music:'desert',color:'#ae4619'}
}
export function seriesCourses(id) {
  return Object.values(courses).filter(t=>t.series===id)
}
