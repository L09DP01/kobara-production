import Image from 'next/image';
import {Snowflake,TreePine} from 'lucide-react';
import styles from './ChristmasDecor.module.css';

export function ChristmasBackdrop(){
  return <div className={styles.backdrop} aria-hidden="true">
    <Image src="/seasonal/christmas-background.webp" alt="" fill priority sizes="100vw" className={styles.background}/>
    <div className={styles.mobileTop}/><div className={styles.mobileBottom}/>
    <div className={styles.flakes}>{Array.from({length:14},(_,index)=><Snowflake key={index} className={styles.flake}
      size={index%3===0?20:12} style={{left:`${(index*17)%100}%`,animationDelay:`-${index*1.7}s`,animationDuration:`${12+index%5*2}s`}}/>)}</div>
  </div>;
}
export function ChristmasHat(){return <Image src="/seasonal/christmas-hat.webp" alt="" aria-hidden="true" width={240} height={254} sizes="94px" className={styles.hat}/>;}
export function ChristmasGreeting({language}:{language:string}){
  return <span className={styles.greeting}><TreePine aria-hidden="true"/>{language==='en'?'Merry Christmas':language==='ht'?'Jwaye Nwèl':'Joyeux Noël'}<TreePine aria-hidden="true"/></span>;
}
