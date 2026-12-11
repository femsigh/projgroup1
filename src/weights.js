//Define the distance, congestion, stair, and slope rules used by each route profile.
//distance,accessibility and congestion are represented in oned edgeweight
//w(e) = length(e) x(1 + alpha x C(e,t)) x A(e, profile)
//length(e) is in meters bc OSMNX measures each segments in meter
//alpha represents how much th eprofile cares about crowds
//A(e,p) accessibility factor >=1, or Infinity when edge is unusable for that profile)

export const ADA_MAX_RAMP_SLOPE = 8.33 //1/12 rise over run
export const METERS_PER_MILE = 1609.344

export const PROFILES ={
    distanceOnly: {
        label: 'Shortest distance',
        alpha: 0,stairs:1, slopePenalty: 0, maxSlope: Infinity, speed:1.4,
    },
    standard: {
        label: 'shortest distance',
        alpha: 0.5,stairs:1, slopePenalty:0, maxSlope:Infinity, speed:1.4,
    },
    avoidStairs: {
        label: 'Avoid stairs',
        alpha:0.5,stairs: 4, slopePenalty:0.3,maxSlope: Infinity, speed: 1.2,
    },
    wheelchair:{
        label:'Wheelchair / step-free',
        alpha: 0.8, stairs: Infinity, slopePenalty:0.5, maxSlope: ADA_MAX_RAMP_SLOPE, speed: 1.0
    },
};

//Relative crowd level by hour(busiest during lunch hour)
const HOURLY = [
    0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.1, 0.3,
    0.7, 0.8, 1.0, 1.1, 1.3, 1.2, 1.0, 1.2,
    1.0, 0.9, 0.8, 0.7, 0.5, 0.3, 0.2, 0.1,
];

export function parseTime(t){
    if(typeof t ==='number') {
        if(!Number.isFinite(t)) throw new Error(`Time must be HH:MM, got "${t}"`);
        return((t % 1440)+ 1440) % 1440;
    }
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(t).trim());
    if(!m) throw new Error(`Time must be HH:MM, got "${t}"`);
    const hour = Number(m[1]), minute = Number(m[2]);
    if(hour > 23 || minute > 59) throw new Error(`Time must be HH:MM, got "${t}"`);
    return hour *60 +minute;
}

export function formatTime(minutes){
    const h = Math.floor(minutes/ 60), m = minutes %60;
    return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
}

//TIme multipler
// Edges that touch a restaurant get x1.4 from 11:00 to 13:59.
export function timeMultipler(minutes, nearDining = false) {
    const h = Math.floor(minutes /60), m = minutes % 60;
   let f =HOURLY[h];
   if(h >= 7 && h<=21 &&(m>= 50 || m<= 5)) f*= 1.3;
   if(nearDining && h>=11 && h<=13) f*=1.4;
   return f;
}

export function congestionAt(edge,minutes){
    const base = edge.congestion ?? 0;
     return Math.min(1, base * timeMultipler(minutes,edge.nearDining));
}

export function accessibilityFactor(edge, profile){
    if(edge.type === 'stairs') return profile.stairs;
    const slope = Math.abs(edge.slopePct || 0);
    if(slope> profile.maxSlope) return Infinity;
    return 1 + profile.slopePenalty * slope;
}

export function edgeweight(edge, profile, minutes){
    const a = accessibilityFactor(edge, profile);
    if(a=== Infinity) return Infinity;
    return edge.length * (1 +profile.alpha * congestionAt(edge, minutes))* a;
}

export function makeWeightFn(profileName = 'distanceOnly', time = '12:00'){
    const profile = typeof profileName === 'string' ? PROFILES[profileName] : profileName;
    if(!profile) throw new Error(`Unknown profile: ${profileName}`);
    const minutes = parseTime(time);
    return (edge) => edgeweight(edge, profile, minutes);
}

export function metersToMiles(meters){
    return meters / METERS_PER_MILE;
}

export function walkingMinutes(meters, speed = PROFILES.distanceOnly.speed){
    if(!Number.isFinite(speed) || speed <= 0) throw new Error('Walking speed must be greater than zero');
    return meters / speed / 60;
}

//to-do walking time: crowds slow down ppl
