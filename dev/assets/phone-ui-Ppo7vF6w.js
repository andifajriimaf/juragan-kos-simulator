import{A as e,D as t,E as n,F as r,I as i,M as a,N as o,T as s,_ as c,a as l,d as u,h as d,j as f,l as p,o as m,r as h,w as g}from"./game-content-BdwWMxCe.js";function _(e){let t=e.reputation??60,n=h(e),r=e.story?.completedCharacterArcs?.length??0,i=e.story?.failedCharacterArcs?.length??0,a=n.completedSideStories.length,o=!!e.story?.kosMelatiBought,s=m(e);return e.money<0&&(e.risk?.loanBalance??0)>0||e.risk?.criticalDebtStartDay?{id:`bangkrut`,title:`Ending Pahit: Kos Disita Penagih Utang`,subtitle:`Kas Minus · Kepercayaan Warga Hilang`,body:`Utang yang dibiarkan menumpuk akhirnya menenggelamkan ${e.kosName}. Kamar satu per satu kosong, dan papan nama kos akhirnya diturunkan. Pelajaran mahal: jaga kas, tagih sewa tepat waktu, dan jangan pakai rentenir untuk menutup utang.`}:s.kosMelatiActive&&s.isWinning&&e.rating<3.4?{id:`kalah_rival`,title:`Ending Rival: Kalah dari Kos Melati`,subtitle:`Anak Kos Berpindah Seberang Jalan`,body:`Satu per satu penghuni ${e.kosName} pindah ke ${s.rivalKosName} karena tarif dan pelayanan lebih menarik. Juragan Somad menang tanpa perlu sombong — kali ini kesabaran dan pelayanan yang menentukan.`}:r>=5&&a>=8?{id:`sahabat`,title:`Ending Hangat: Keluarga Besar Kos`,subtitle:`Semua Cerita Pribadi Tuntas`,body:`${e.kosName} bukan cuma bisnis — semua anak kos punya cerita yang tuntas: skripsi, wisuda, sampai Mbah Darmi dan cucu-cucunya. Warga RT 04 menyebut kosmu sebagai rumah kedua sejati${o?`, bahkan Kos Melati ikut jadi bagian keluarga besar ini`:``}.`}:t>=75&&r>=3?{id:`emas`,title:`Ending Emas: Juragan Panutan RT 04!`,subtitle:`Reputasi Tinggi · Dicintai Anak Kos & Warga`,body:`Berkat kebijaksanaanmu, ${e.kosName} bukan cuma sukses besar${o?` dan berhasil mengakuisisi Kos Melati`:` mengalahkan Kos Melati`}, tapi juga jadi rumah kedua yang dirindukan semua anak kos!`}:t<40||i>=3?{id:`bisnis`,title:`Ending Bisnis: Taipan Kos Bertangan Besi`,subtitle:`Kaya Raya · Tegas Tanpa Kompromi`,body:`Kosanmu merajai bisnis properti RT 04 dan ${o?`membeli Kos Melati`:`menumbangkan saingan`}, meski warga mengenalmu sebagai juragan yang super ketat soal uang — beberapa anak kos pergi dengan cerita kurang enak.`}:{id:`seimbang`,title:`Ending Seimbang: Juragan Properti Sukses!`,subtitle:`Bisnis Lancar · Reputasi Terjaga`,body:`Dari kos kumuh warisan, kamu berhasil membawa ${e.kosName} jadi kos idaman di RT 04${o?` hingga mengambil alih Kos Melati`:``}! Kamu tetap bisa lanjut bermain & ekspansi cabang baru.`}}var v=[{id:`emas`,title:`Ending Emas: Juragan Panutan`,hint:`Reputasi ≥ 75 & 3 cerita pribadi selesai`},{id:`seimbang`,title:`Ending Seimbang: Juragan Sukses`,hint:`Bisnis lancar & reputasi terjaga`},{id:`bisnis`,title:`Ending Bisnis: Taipan Bertangan Besi`,hint:`Reputasi < 40 atau 3 cerita pribadi gagal`},{id:`sahabat`,title:`Ending Sahabat: Keluarga Besar Kos`,hint:`5 arc & 8 cerita pribadi tuntas`},{id:`kalah_rival`,title:`Ending Kalah Rival: Kos Melati Unggul`,hint:`Kos Melati unggul & Rating < 3,4`},{id:`bangkrut`,title:`Ending Bangkrut: Kos Disita`,hint:`Kas minus dengan utang menumpuk`}];function y(e){let t=h(e);if(!t.endingSeen)return null;let n=_(e).id;return t.seenEndings.includes(n)?null:(t.seenEndings.push(n),n)}var b=[{id:`first_tenant`,title:`Juragan Pemula`,desc:`Terima penghuni kos pertamamu.`,rewardMoney:35e3,rewardRating:.05,isUnlocked:e=>e.tenantsServed>=1||e.rooms.some(e=>e.tenant!==null)},{id:`full_floor1`,title:`Lantai 1 Ludes!`,desc:`Isi penuh ketiga kamar di Lantai 1 (101–103).`,rewardMoney:9e4,rewardRating:.1,isUnlocked:e=>e.rooms.filter(e=>e.floor===1&&(e.block??`A`)===`A`&&e.tenant).length>=3},{id:`side_story_friend`,title:`Juragan Sahabat Anak Kos`,desc:`Selesaikan minimal 2 Cerita Pribadi (Side-Story) anak kos.`,rewardMoney:8e4,rewardRating:.12,isUnlocked:e=>(e.story?.completedSideStories.length??0)>=2},{id:`entrepreneur`,title:`Pengusaha Sampingan`,desc:`Layani minimal 3 pelanggan di Warung atau Laundry Blok B.`,rewardMoney:15e4,rewardRating:.15,isUnlocked:e=>(e.story?.warungServedCount??0)+(e.laundry?.todayCustomersServed??0)+(e.story?.laundryServedCount??0)>=3},{id:`level_up_2`,title:`Juragan Bertingkat`,desc:`Bangun Lantai 2 (Kamar 201–203).`,rewardMoney:25e4,rewardRating:.15,isUnlocked:e=>!!e.upgrades.lantai_2},{id:`full_floor2`,title:`Lantai 2 Penuh Sesak!`,desc:`Isi penuh semua kamar di Lantai 2 Blok A (201–203).`,rewardMoney:3e5,rewardRating:.15,isUnlocked:e=>e.rooms.filter(e=>e.floor===2&&(e.block??`A`)===`A`&&e.tenant).length>=3},{id:`pet_lover`,title:`Pecinta Hewan Kos`,desc:`Adopsi Kucing dan Anjing Pug sekaligus di halaman kos.`,rewardMoney:2e5,rewardRating:.15,isUnlocked:e=>!!(e.hasPetCat&&e.hasPetDog)},{id:`hired_staff`,title:`Bos Punya Karyawan`,desc:`Rekrut Staf Kang Ujang untuk membantu menjaga kebersihan kos.`,rewardMoney:18e4,rewardRating:.1,isUnlocked:e=>!!e.staffHired},{id:`exterior_makeover`,title:`Kos Estetik Kekinian`,desc:`Ganti cat luar bangunan kos atau renovasi Taman/Fasad Mewah.`,rewardMoney:22e4,rewardRating:.15,isUnlocked:e=>!!(e.exteriorPaint||e.upgrades.taman_mewah||e.upgrades.fasad_mewah)},{id:`expand_block_b`,title:`Ekspansi Blok B!`,desc:`Beli Lahan Baru di sebelah kanan untuk membuka Blok B.`,rewardMoney:45e4,rewardRating:.2,isUnlocked:e=>!!e.upgrades.lahan_baru},{id:`block_b_floor2`,title:`Menara Kembar Blok B`,desc:`Bangun Lantai 2 Blok B (Kamar 303–304) untuk kapasitas 12 kamar.`,rewardMoney:6e5,rewardRating:.2,isUnlocked:e=>!!e.upgrades.blok_b_lantai_2},{id:`full_empire_10`,title:`Juragan 10+ Penghuni`,desc:`Miliki minimal 10 kamar terisi secara bersamaan di Blok A & Blok B.`,rewardMoney:75e4,rewardRating:.2,isUnlocked:e=>e.rooms.filter(e=>e.tenant!==null).length>=10},{id:`beat_rival`,title:`Kalahkan Juragan Somad!`,desc:`Lampaui Rating (≥ 4.4) & jumlah penghuni (≥ 5) Kos Megah milik rival sebelah.`,rewardMoney:4e5,rewardRating:.2,isUnlocked:e=>e.rating>=4.4&&e.rooms.filter(e=>e.tenant!==null).length>=5},{id:`level_10_pro`,title:`Juragan Senior (Lv. 10)`,desc:`Capai Level 10 dalam perjalanan membangun kerajaan kos.`,rewardMoney:35e4,rewardRating:.15,isUnlocked:e=>l(e)>=10},{id:`level_25_master`,title:`Master Properti (Lv. 25)`,desc:`Capai Level 25 dengan reputasi kos yang semakin harum.`,rewardMoney:6e5,rewardRating:.2,isUnlocked:e=>l(e)>=25},{id:`sultan_kos`,title:`Sultan Properti RT 04`,desc:`Kumpulkan total pendapatan ≥ Rp 15.000.000 & Rating ≥ 4.8.`,rewardMoney:8e5,rewardRating:.2,isUnlocked:e=>e.totalEarned>=15e6&&e.rating>=4.8},{id:`legend_100`,title:`Legenda Juragan Kos (Lv. 50)`,desc:`Capai Level 50 dan buktikan dominasimu atas seluruh kos di kota!`,rewardMoney:15e5,rewardRating:.25,isUnlocked:e=>l(e)>=50},{id:`ending_first`,title:`Penutup Cerita Pertama`,desc:`Capai ending pertamamu dan simpan di Koleksi Ending (HP → Rival & Pencapaian).`,rewardMoney:25e4,rewardRating:.1,isUnlocked:e=>(e.story?.seenEndings?.length??0)>=1},{id:`ending_gold`,title:`Ending Emas Juragan Panutan`,desc:`Capai Ending Emas: reputasi ≥75 & 3 cerita pribadi selesai.`,rewardMoney:5e5,rewardRating:.15,isUnlocked:e=>!!e.story?.seenEndings?.includes(`emas`)},{id:`ending_sahabat`,title:`Ending Sahabat Keluarga Besar Kos`,desc:`Capai Ending Sahabat: semua 5 arc & 8 cerita pribadi tuntas.`,rewardMoney:6e5,rewardRating:.2,isUnlocked:e=>!!e.story?.seenEndings?.includes(`sahabat`)}],x=`juragan_kos_audio_v1`,S=class{ctx=null;masterGain=null;limiter=null;bgmBus=null;ambienceBus=null;noiseBuf=null;bgmDucked=!1;settings={muted:!1,master:.8,sfx:.85,bgm:.45};constructor(){try{let e=localStorage.getItem(x);if(e){let t=JSON.parse(e);this.settings={...this.settings,...t}}}catch{}}updateSettings(e){this.settings={...this.settings,...e};try{localStorage.setItem(x,JSON.stringify(this.settings))}catch{}}ensure(){if(!this.ctx){let e=window.AudioContext||window.webkitAudioContext;e&&(this.ctx=new e)}if(this.ctx&&!this.masterGain){let e=this.ctx,t=e.createGain();t.gain.value=1;let n=e.createDynamicsCompressor();n.threshold.value=-10,n.knee.value=14,n.ratio.value=6,n.attack.value=.004,n.release.value=.14,t.connect(n),n.connect(e.destination);let r=e.createGain();r.gain.value=this.bgmDucked?.5:1,r.connect(t);let i=e.createGain();i.gain.value=1,i.connect(t),this.masterGain=t,this.limiter=n,this.bgmBus=r,this.ambienceBus=i}return this.ctx&&this.ctx.state===`suspended`&&this.ctx.resume().catch(()=>{}),this.ctx}setDucking(e){this.bgmDucked!==e&&(this.bgmDucked=e,this.ctx&&this.bgmBus&&this.bgmBus.gain.setTargetAtTime(e?.5:1,this.ctx.currentTime,.12))}getDestNode(e){return this.ctx?e===`bgm`?this.bgmBus??this.masterGain??this.ctx.destination:e===`ambience`?this.ambienceBus??this.masterGain??this.ctx.destination:this.masterGain??this.ctx.destination:null}effectiveAmbienceVol(e){if(this.settings.muted)return 0;let t=Math.max(this.settings.sfx*.72,this.settings.bgm);return e*this.settings.master*t}getNoiseBuffer(e){if(this.noiseBuf&&this.noiseBuf.sampleRate===e.sampleRate)return this.noiseBuf;let t=e.sampleRate*2,n=e.createBuffer(1,t,e.sampleRate),r=n.getChannelData(0),i=0,a=0,o=0;for(let e=0;e<t;e++){let t=Math.random()*2-1;i=.99765*i+t*.099046,a=.963*a+t*.2965164,o=.57*o+t*1.0526913,r[e]=(i+a+o+t*.1848)*.14}return this.noiseBuf=n,n}effectiveSfxVol(e){return this.settings.muted?0:e*this.settings.master*this.settings.sfx}effectiveBgmVol(e){return this.settings.muted?0:e*this.settings.master*this.settings.bgm}tone(e,t,n=`sine`,r=.12,i=0,a,o=!1,s,c,l){let u=c??(o?`bgm`:`sfx`),d=u===`bgm`?this.effectiveBgmVol(r):u===`ambience`?this.effectiveAmbienceVol(r):this.effectiveSfxVol(r);if(d<=.001)return;let f=this.ensure();if(!f)return;let p=f.currentTime+i,m=f.createOscillator(),h=f.createGain(),g=u===`sfx`,_=g?1+(Math.random()-.5)*.05:1,v=g?.92+Math.random()*.16:1;if(m.type=n,m.frequency.setValueAtTime(e*_,p),a&&m.frequency.exponentialRampToValueAtTime(Math.max(20,a*_),p+t),h.gain.setValueAtTime(5e-4,p),h.gain.linearRampToValueAtTime(d*v,p+(u===`bgm`?.05:.01)),h.gain.exponentialRampToValueAtTime(5e-4,p+t),s){let e=f.createBiquadFilter();e.type=`lowpass`,e.frequency.setValueAtTime(s,p),m.connect(e),e.connect(h)}else m.connect(h);let y=this.getDestNode(u);if(typeof l==`number`&&typeof f.createStereoPanner==`function`){let e=f.createStereoPanner();e.pan.setValueAtTime(Math.max(-.85,Math.min(.85,l)),p),h.connect(e),e.connect(y)}else h.connect(y);m.start(p),m.stop(p+t+.04)}noiseBurst(e,t,n,r,i=1.2,a=0,o=!1,s,c){let l=s??(o?`bgm`:`sfx`),u=l===`bgm`?this.effectiveBgmVol(t):l===`ambience`?this.effectiveAmbienceVol(t):this.effectiveSfxVol(t);if(u<=.001)return;let d=this.ensure();if(!d)return;let f=d.currentTime+a,p=d.createBufferSource();p.buffer=this.getNoiseBuffer(d);let m=d.createBiquadFilter();m.type=n,m.frequency.setValueAtTime(r,f),m.Q.setValueAtTime(i,f);let h=d.createGain();h.gain.setValueAtTime(5e-4,f),h.gain.linearRampToValueAtTime(u,f+Math.min(.015,e*.25)),h.gain.exponentialRampToValueAtTime(5e-4,f+e),p.connect(m),m.connect(h);let g=this.getDestNode(l);if(typeof c==`number`&&typeof d.createStereoPanner==`function`){let e=d.createStereoPanner();e.pan.setValueAtTime(Math.max(-.85,Math.min(.85,c)),f),h.connect(e),e.connect(g)}else h.connect(g);p.start(f,Math.random()*.8),p.stop(f+e+.03)}dispose(){this.ctx&&=(this.ctx.state!==`closed`&&this.ctx.close().catch(()=>{}),null),this.masterGain=null,this.limiter=null,this.bgmBus=null,this.ambienceBus=null,this.noiseBuf=null}},C=class{timeOfDay=8;isRaining=!1;isSnowing=!1;isIndoors=!1;rainSource=null;rainFilter=null;rainGain=null;birdCooldown=3.5;roosterCooldown=6;cricketCooldown=2;cicadaCooldown=4.5;breezeCooldown=9;thunderCooldown=14;baksoCooldown=24;vendorBellCooldown=28;rondaCooldown=30;trafficCooldown=1.4;footstepTimer=0;core;playFootstep;constructor(e,t){this.core=e,this.playFootstep=t}syncRainGain(){if(!this.core.ctx||!this.rainGain||!this.rainFilter)return;let e=this.core.ctx.currentTime,t=this.isRaining?this.core.effectiveAmbienceVol(this.isIndoors?.075:.18):this.isSnowing?this.core.effectiveAmbienceVol(this.isIndoors?.03:.08):1e-4;this.rainGain.gain.setTargetAtTime(Math.max(1e-4,t),e,.35),this.rainFilter.frequency.setTargetAtTime(this.isSnowing?this.isIndoors?260:420:this.isIndoors?480:980,e,.3)}ensureRainLoop(){if(this.rainSource||!this.core.ctx||this.core.ctx.state!==`running`)return;let e=this.core.ctx.createBufferSource();e.buffer=this.core.getNoiseBuffer(this.core.ctx),e.loop=!0;let t=this.core.ctx.createBiquadFilter();t.type=`bandpass`,t.frequency.value=1150,t.Q.value=.65;let n=this.core.ctx.createGain();n.gain.value=1e-4,e.connect(t),t.connect(n),n.connect(this.core.getDestNode(`ambience`)),e.start(),this.rainSource=e,this.rainFilter=t,this.rainGain=n}update(e,t,n,r,i,a,o=1,s=1){this.timeOfDay=t;let c=n===`rain`,l=n===`snow`;if(c!==this.isRaining||l!==this.isSnowing||i!==this.isIndoors?(this.isRaining=c,this.isSnowing=l,this.isIndoors=i,(c||l)&&this.ensureRainLoop(),this.syncRainGain()):(c||l)&&!this.rainSource&&(this.ensureRainLoop(),this.syncRainGain()),this.core.ctx&&this.core.ctx.state===`running`&&!this.core.settings.muted){if(r){if(this.footstepTimer-=e,this.footstepTimer<=0){this.playFootstep(a);let e=Math.max(.55,Math.min(1.85,o*Math.min(1.35,Math.max(.85,s))));this.footstepTimer=Math.max(.18,Math.min(.48,.34/e))}}else this.footstepTimer=.08;this.isRaining?(this.thunderCooldown-=e,this.thunderCooldown<=0&&(this.thunderCooldown=18+Math.random()*20,this.playSoftThunder())):t>=5.5&&t<16.5&&!i?(t<8.5&&(this.roosterCooldown-=e,this.roosterCooldown<=0&&(this.roosterCooldown=26+Math.random()*18,this.playRoosterCrow())),this.birdCooldown-=e,this.birdCooldown<=0&&(this.birdCooldown=7.5+Math.random()*8.5,this.playBirdChirp()),t>=10&&t<17.5&&(this.baksoCooldown-=e,this.baksoCooldown<=0&&(this.baksoCooldown=28+Math.random()*22,this.playBaksoClink())),t>=12&&(this.breezeCooldown-=e,this.breezeCooldown<=0&&(this.breezeCooldown=14+Math.random()*12,this.playSoftBreeze()))):t>=16.5&&t<18.5&&!i?(this.cicadaCooldown-=e,this.cicadaCooldown<=0&&(this.cicadaCooldown=6.5+Math.random()*6,this.playCicadaHum()),this.birdCooldown-=e,this.birdCooldown<=0&&(this.birdCooldown=10+Math.random()*9,this.playBirdChirp()),this.vendorBellCooldown-=e,this.vendorBellCooldown<=0&&(this.vendorBellCooldown=26+Math.random()*20,this.playStreetVendorBell()),this.breezeCooldown-=e,this.breezeCooldown<=0&&(this.breezeCooldown=12+Math.random()*10,this.playSoftBreeze())):(t>=18.5||t<5.2)&&!i&&(this.cricketCooldown-=e,this.cricketCooldown<=0&&(this.cricketCooldown=3.2+Math.random()*4.5,this.playCricketChirp()),(t>=21||t<3.5)&&(this.rondaCooldown-=e,this.rondaCooldown<=0&&(this.rondaCooldown=34+Math.random()*24,this.playKentongan())))}}updateTraffic(e,t,n){if(t&&this.core.ctx&&this.core.ctx.state===`running`&&!this.core.settings.muted&&(this.trafficCooldown-=e,this.trafficCooldown<=0&&n)){this.trafficCooldown=n.kind===`motor`?2.4+Math.random()*1.2:2.8+Math.random()*1.4;let e=Math.min(1,n.proximity*.75);if(n.kind===`motor`){let t=210+Math.random()*35;this.core.tone(t,.72,`triangle`,.032*e,0,t*.72,!0,520),this.core.noiseBurst(.65,.055*e,`bandpass`,540,1.1,.03,!0)}else{let t=112+Math.random()*16;this.core.tone(t,.95,`sine`,.034*e,0,t*.8,!0,220),this.core.noiseBurst(.95,.08*e,`bandpass`,360,.7,.02,!0),this.core.noiseBurst(.85,.045*e,`lowpass`,280,.6,.05,!0)}}}resetNodes(){this.rainSource=null,this.rainFilter=null,this.rainGain=null}playBirdChirp(){let e=this.core.effectiveAmbienceVol(.022);if(!this.core.ctx||e<=.001)return;let t=this.core.ctx,n=t.currentTime,r=2+Math.floor(Math.random()*2),i=3500+Math.random()*1100,a=(Math.random()*2-1)*.6,o=.72+Math.random()*.28,s=0;for(let c=0;c<r;c++){let r=.042+Math.random()*.026,l=n+s,u=l+r,d=t.createOscillator();d.type=`sine`;let f=i*(.94+Math.random()*.14);d.frequency.setValueAtTime(f,l),d.frequency.exponentialRampToValueAtTime(f*(c%2==0?1.18:.84),l+r*.65),d.frequency.exponentialRampToValueAtTime(f*.92,u);let p=t.createOscillator();p.type=`sine`,p.frequency.setValueAtTime(42+Math.random()*28,l);let m=t.createGain();m.gain.setValueAtTime(160+Math.random()*120,l),p.connect(m),m.connect(d.frequency);let h=t.createBiquadFilter();h.type=`bandpass`,h.frequency.setValueAtTime(f,l),h.Q.setValueAtTime(2.6,l);let g=t.createGain();g.gain.setValueAtTime(1e-4,l),g.gain.linearRampToValueAtTime(e*o,l+.01),g.gain.exponentialRampToValueAtTime(1e-4,u),d.connect(h),h.connect(g);let _=this.core.getDestNode(`ambience`);if(typeof t.createStereoPanner==`function`){let e=t.createStereoPanner();e.pan.setValueAtTime(a,l),g.connect(e),e.connect(_)}else g.connect(_);d.start(l),p.start(l),d.stop(u+.015),p.stop(u+.015),s+=r+.045+Math.random()*.05}}playBaksoClink(){if(!this.core.ctx||this.core.settings.muted)return;let e=(Math.random()<.5?-1:1)*(.35+Math.random()*.25);for(let t of[0,.17,.34,.68,.85])this.core.tone(2480+Math.random()*60,.085,`sine`,.016,t,2420,!1,3200,`ambience`,e),this.core.tone(4960,.045,`triangle`,.007,t,4880,!1,5400,`ambience`,e)}playKentongan(){if(!this.core.ctx||this.core.settings.muted)return;let e=(Math.random()*2-1)*.55;for(let t of[0,.24,.48])this.core.tone(360,.09,`triangle`,.022,t,290,!1,750,`ambience`,e)}playRoosterCrow(){if(!this.core.ctx||this.core.settings.muted)return;let e=(Math.random()*2-1)*.6;this.core.tone(540,.14,`sawtooth`,.022,0,620,!1,1400,`ambience`,e),this.core.tone(680,.13,`sawtooth`,.025,.16,760,!1,1500,`ambience`,e),this.core.tone(720,.12,`sawtooth`,.024,.31,660,!1,1400,`ambience`,e),this.core.tone(860,.52,`sawtooth`,.028,.45,580,!1,1550,`ambience`,e)}playCricketChirp(){let e=3850+Math.random()*250,t=(Math.random()*2-1)*.6;for(let n=0;n<3;n++)this.core.tone(e,.045,`sine`,.018,n*.075,e*.98,!1,void 0,`ambience`,t)}playCicadaHum(){if(!this.core.ctx||this.core.settings.muted)return;let e=(Math.random()*2-1)*.65,t=4200+Math.random()*320;this.core.tone(t,.95,`sine`,.011,0,t*.99,!1,4800,`ambience`,e),this.core.tone(t*1.012,.9,`sine`,.008,.04,t*1.005,!1,4800,`ambience`,e)}playStreetVendorBell(){if(!this.core.ctx||this.core.settings.muted)return;let e=(Math.random()<.5?-1:1)*(.4+Math.random()*.25),t=[0,.22,.44];for(let n=0;n<t.length;n++){let r=n===1?1567.98:1318.51;this.core.tone(r,.18,`sine`,.013,t[n],r*.995,!1,2400,`ambience`,e),this.core.tone(r*2,.09,`triangle`,.005,t[n],r*1.99,!1,4200,`ambience`,e)}}playSoftBreeze(){if(!this.core.ctx||this.core.settings.muted)return;let e=(Math.random()*2-1)*.4;this.core.noiseBurst(1.6,.022,`bandpass`,520,1.2,0,!1,`ambience`,e)}playSoftThunder(){let e=(Math.random()*2-1)*.45;this.core.noiseBurst(.11,.1,`bandpass`,1900,1.4,0,!1,`ambience`,e),this.core.noiseBurst(.32,.09,`bandpass`,900,.9,.06,!1,`ambience`,e),this.core.noiseBurst(1.9,.16,`lowpass`,180,.8,.1,!1,`ambience`,e),this.core.tone(68,1.4,`sine`,.045,.14,38,!1,150,`ambience`,e)}},w={morning:{chords:[[196,246.94,293.66,369.99],[164.81,196,246.94,293.66],[261.63,329.63,392,493.88],[293.66,369.99,440,493.88]],phraseA:[587.33,659.25,739.99,587.33,493.88,587.33,659.25,587.33],phraseB:[783.99,739.99,659.25,587.33,523.25,587.33,493.88,587.33],padFilter:1080,padVol:.026,melVol:.04,melDur:.62},day:{chords:[[261.63,329.63,392,493.88],[220,261.63,329.63,392],[174.61,220,261.63,329.63],[196,246.94,293.66,329.63]],phraseA:[523.25,659.25,587.33,523.25,440,523.25,587.33,659.25],phraseB:[659.25,587.33,523.25,440,392,440,523.25,587.33],padFilter:960,padVol:.028,melVol:.042,melDur:.65},sunset:{chords:[[293.66,349.23,440,523.25],[196,246.94,293.66,349.23],[261.63,329.63,392,493.88],[220,261.63,329.63,493.88]],phraseA:[587.33,523.25,440,392,440,523.25,493.88,392],phraseB:[659.25,587.33,523.25,493.88,440,523.25,440,392],padFilter:880,padVol:.026,melVol:.038,melDur:.78},night:{chords:[[220,261.63,329.63,493.88],[174.61,220,261.63,329.63],[261.63,329.63,392,493.88],[164.81,196,246.94,293.66]],phraseA:[392,440,329.63,392,349.23,329.63,293.66,329.63],phraseB:[440,392,329.63,293.66,329.63,392,349.23,329.63],padFilter:740,padVol:.021,melVol:.028,melDur:1.05},rain:{chords:[[293.66,349.23,440,523.25,659.25],[196,246.94,329.63,392],[261.63,329.63,392,493.88,587.33],[220,261.63,329.63,392,493.88]],phraseA:[659.25,587.33,523.25,493.88,440,392,440,523.25],phraseB:[587.33,523.25,493.88,440,392,440,493.88,523.25],padFilter:700,padVol:.022,melVol:.03,melDur:.98}};function T(e,t){return t?`rain`:e>=18.5||e<5.5?`night`:e>=15.5?`sunset`:e<11.5?`morning`:`day`}var E=.68,D=.15,O=class{bgmTimer=null;nextBgmTime=0;bgmStep=0;bgmPausedByVisibility=!1;bgmPausedByMenu=!1;bgmWasRunningBeforePause=!1;core;mood;constructor(e,t){this.core=e,this.mood=t}start(){this.bgmTimer===null&&(this.nextBgmTime=0,this.bgmTimer=window.setInterval(()=>{if(this.core.settings.muted||this.core.settings.bgm<=.01||!this.core.ctx||this.core.ctx.state!==`running`){this.nextBgmTime=0;return}let e=this.core.ctx.currentTime;for(this.nextBgmTime<e-.5&&(this.nextBgmTime=e+.05);this.nextBgmTime<e+D;){let t=Math.max(0,this.nextBgmTime-e),n=T(this.mood.timeOfDay,this.mood.isRaining),r=w[n],i=Math.floor(this.bgmStep/4)%r.chords.length,a=this.bgmStep%4,o=r.chords[i],s=Math.floor(this.bgmStep/16)%2==1;if(a===0){for(let e=0;e<o.length;e++)this.core.tone(o[e],2.25,`triangle`,r.padVol,t+e*.048,void 0,!0,r.padFilter,`bgm`);this.core.tone(o[0]*.5,2.3,`sine`,.04,t,void 0,!0,320,`bgm`)}else if(a===2&&(n===`morning`||n===`sunset`)){let e=o[o.length-1];this.core.tone(e,.85,`triangle`,.014,t+.04,void 0,!0,1200,`bgm`)}let c=s?r.phraseB:r.phraseA;if(a===0||a===2||a===3&&n!==`night`&&n!==`rain`){let e=c[this.bgmStep%c.length];this.core.tone(e,r.melDur,`sine`,r.melVol,t+.02,void 0,!0,1500,`bgm`)}this.bgmStep++,this.nextBgmTime+=E}},25))}setGamePaused(e){e!==this.bgmPausedByMenu&&(this.bgmPausedByMenu=e,e?(this.bgmTimer!==null&&(window.clearInterval(this.bgmTimer),this.bgmTimer=null,this.bgmWasRunningBeforePause=!0),this.nextBgmTime=0,this.core.ctx&&this.core.ctx.state===`running`&&this.core.ctx.suspend().catch(()=>{})):this.bgmPausedByVisibility||(this.core.ctx&&this.core.ctx.state===`suspended`&&this.core.ctx.resume().catch(()=>{}),this.bgmWasRunningBeforePause&&(this.bgmWasRunningBeforePause=!1,this.start())))}pauseForBackground(){this.bgmTimer!==null&&(window.clearInterval(this.bgmTimer),this.bgmTimer=null,this.bgmPausedByVisibility=!0),this.nextBgmTime=0,this.core.ctx&&this.core.ctx.state===`running`&&this.core.ctx.suspend().catch(()=>{})}resumeFromBackground(){this.bgmPausedByMenu?this.bgmPausedByVisibility=!1:(this.core.ctx&&this.core.ctx.state===`suspended`&&this.core.ctx.resume().catch(()=>{}),this.bgmPausedByVisibility&&(this.bgmPausedByVisibility=!1,this.start()))}dispose(){this.bgmTimer!==null&&(window.clearInterval(this.bgmTimer),this.bgmTimer=null),this.bgmPausedByVisibility=!1,this.nextBgmTime=0,this.bgmStep=0}},k=class{core;constructor(e){this.core=e}playFootstep(e=`tile`){e===`tile`?(this.core.noiseBurst(.055,.07,`bandpass`,1150+Math.random()*220,2.2),this.core.tone(135+Math.random()*20,.045,`triangle`,.04,0,75)):e===`grass`?this.core.noiseBurst(.075,.065,`bandpass`,780+Math.random()*180,1.2):(this.core.noiseBurst(.06,.085,`bandpass`,920+Math.random()*180,1.6),this.core.tone(110+Math.random()*15,.05,`sine`,.045,0,62))}playKnock(){for(let e=0;e<3;e++){let t=e*.145;this.core.tone(240+e*8,.075,`triangle`,.14,t,115,!1,650),this.core.noiseBurst(.04,.12,`bandpass`,580,2.4,t)}}playSwitch(e){this.core.noiseBurst(.025,.16,`highpass`,1800,1.5,0),this.core.tone(e?920:640,.035,`triangle`,.11,0,e?1280:420)}playWhatsapp(){this.core.tone(660,.085,`sine`,.11,0,740),this.core.tone(988,.16,`sine`,.12,.075)}playNpcVoice(e=`male`,t=`neutral`){let n=e===`female`?360:215,r=t===`happy`?1.12:t===`angry`?.88:1,i=t===`angry`?2:3;for(let e=0;e<i;e++){let i=n*r*(.94+Math.random()*.18),a=t===`happy`?i*1.12:t===`angry`?i*.86:i*1.03;this.core.tone(i,.075,`triangle`,.085,e*.075,a,!1,1100)}}playLaundryWash(){this.core.noiseBurst(.28,.14,`bandpass`,620,1.8,0),this.core.tone(280,.14,`sine`,.08,.04,460),this.core.tone(360,.16,`sine`,.08,.14,580)}playCash(){this.core.noiseBurst(.04,.1,`highpass`,3200,1.5,0),this.core.tone(1046.5,.11,`triangle`,.14,0),this.core.tone(1318.5,.16,`triangle`,.15,.065),this.core.tone(2093,.28,`sine`,.11,.13)}playClick(){this.core.noiseBurst(.018,.07,`highpass`,2200,1.4,0),this.core.tone(560,.042,`triangle`,.075,0,680)}playDoor(e){this.core.noiseBurst(.03,.11,`bandpass`,1400,2,0),this.core.tone(e?190:250,.16,`triangle`,.09,.02,e?285:145,!1,520),e||this.core.tone(110,.09,`sine`,.12,.14,58)}playSweep(){this.core.noiseBurst(.16,.16,`bandpass`,1350,1.1,0),this.core.noiseBurst(.18,.15,`bandpass`,1550,1.1,.15)}playRepair(){this.core.noiseBurst(.035,.14,`bandpass`,1900,2.2,0),this.core.noiseBurst(.035,.14,`bandpass`,2200,2.2,.09),this.core.tone(523.25,.11,`triangle`,.11,.16),this.core.tone(783.99,.18,`triangle`,.12,.24),this.core.tone(1046.5,.24,`sine`,.1,.32)}playHorn(e=`car`){e===`motor`?(this.core.tone(860,.12,`square`,.13,0,845,!1,2200),this.core.tone(1720,.12,`triangle`,.06,0,1690,!1,2800),this.core.tone(860,.19,`square`,.14,.16,835,!1,2200),this.core.tone(1720,.19,`triangle`,.06,.16,1670,!1,2800)):(this.core.tone(330,.18,`sawtooth`,.14,0,326,!1,1050),this.core.tone(415,.18,`sawtooth`,.13,0,411,!1,1150),this.core.tone(330,.42,`sawtooth`,.15,.22,324,!1,1050),this.core.tone(415,.42,`sawtooth`,.14,.22,409,!1,1150))}playSizzle(e=`fry`){this.core.ctx&&!this.core.settings.muted&&(e===`fry`?(this.core.noiseBurst(.55,.085,`highpass`,2400,.9,0,!1),this.core.noiseBurst(.42,.055,`bandpass`,4200,1.4,.06,!1)):(this.core.noiseBurst(.28,.075,`bandpass`,900,.8,0,!1),this.core.noiseBurst(.18,.05,`highpass`,3200,1.1,.08,!1)))}playAlert(){this.core.tone(520,.12,`sine`,.1,0),this.core.tone(390,.18,`sine`,.1,.13)}playBell(){this.core.tone(784,.15,`sine`,.11,0),this.core.tone(1046.5,.3,`sine`,.11,.12)}playPlace(){this.core.tone(145,.09,`sine`,.15,0,72),this.core.noiseBurst(.04,.1,`bandpass`,720,1.5,0),this.core.tone(540,.13,`triangle`,.1,.055,680)}},A=new class extends k{ambience;bgm;constructor(){super(new S),this.ambience=new C(this.core,e=>this.playFootstep(e)),this.bgm=new O(this.core,this.ambience)}get settings(){return this.core.settings}updateSettings(e){this.core.updateSettings(e),this.ambience.syncRainGain()}setDucking(e){this.core.setDucking(e)}updateAmbience(e,t,n,r,i,a,o=1,s=1){this.ambience.update(e,t,n,r,i,a,o,s)}updateTrafficAudio(e,t,n){this.ambience.updateTraffic(e,t,n)}startBgm(){this.bgm.start()}setGamePaused(e){this.bgm.setGamePaused(e)}pauseForBackground(){this.bgm.pauseForBackground()}resumeFromBackground(){this.bgm.resumeFromBackground()}dispose(){this.bgm.dispose(),this.core.dispose(),this.ambience.resetNodes()}};function j(e){return String(e??``).replace(/&/g,`&amp;`).replace(/</g,`&lt;`).replace(/>/g,`&gt;`).replace(/"/g,`&quot;`).replace(/'/g,`&#39;`)}function M(e){let t=e.rooms.filter(e=>e.tenant),n=t.reduce((t,n)=>t+(n.tenant.agreedRent||o(n.furniture,n.wallPaint,e.upgrades.fasad_mewah,e.kosTheme)),0),r=t.filter(e=>e.tenant.rentStatus===`late`).length,a=t.filter(e=>e.tenant.rentStatus===`due`).length,s=t.length-r-a,c=t.map(t=>{let n=t.tenant,r=e.rooms.indexOf(t),a=n.agreedRent||o(t.furniture,t.wallPaint,e.upgrades.fasad_mewah,e.kosTheme),s=Object.values(t.furniture).filter(Boolean).length,c=n.nextBillDay??e.day,l=Math.max(0,c-e.day),d=u.rentAndArrears.fleeAfterLateDays,f=Math.min(Math.max(1,n.missedPayments??1),d),p=n.rentStatus===`late`?`<span class="bill-badge late">Nunggak ${f}/${d} hr</span>`:n.rentStatus===`due`?`<span class="bill-badge due">Jatuh Tempo</span>`:`<span class="bill-badge paid">Lunas · ${l} hr</span>`,m=n.rentStatus===`paid`&&n.lastScheduleReminderBillDay===c,h=n.rentStatus===`paid`&&l>2,g=m||h,_=n.rentStatus===`late`?`bill-remind-btn urgent`:n.rentStatus===`due`?`bill-remind-btn warn`:g?`bill-remind-btn sent`:`bill-remind-btn`,v=n.rentStatus===`late`&&typeof n.politePayDay==`number`?` · <b style="color:#b45309;">janji bayar H.${n.politePayDay}</b>`:``;return`
          <div class="bill-card ${n.rentStatus}">
            <div class="bill-card-top">
              <div class="bill-room-col">
                <div class="bill-room">Kamar ${t.id} · ${j(n.name)}</div>
                <div class="bill-meta">${s} barang · <b>${i(a)}</b>/10 hari${v}</div>
              </div>
              ${p}
            </div>
            <button class="${_}" data-remind="${r}"${g?` disabled`:``}>
              ${n.rentStatus===`late`?`🔔 Tagih Tunggakan via WA`:n.rentStatus===`due`?`💳 Tagih Sewa via WA`:m?`✓ Pengingat Terkirim`:h?`📅 Pengingat aktif H-2`:`📅 Kirim Pengingat Jadwal`}
            </button>
          </div>
        `}).join(``);return`
      <div class="phone-app-header bill-header">
        <button id="phone-go-home" class="phone-back-btn">←</button>
        <div>
          <div class="wa-chat-name">Tagihan &amp; Sewa Kos</div>
          <div class="wa-chat-sub">${t.length} kamar terisi</div>
        </div>
      </div>
      <div class="phone-scroll-body">
        <div class="bill-hero-card">
          <div class="bill-hero-lbl">POTENSI SEWA BULANAN</div>
          <div class="bill-hero-val">${i(n)}</div>
          <div class="bill-hero-pills">
            <span class="bill-hero-pill paid">✓ ${s} Lunas</span>
            ${a>0?`<span class="bill-hero-pill due">⏳ ${a} Jatuh Tempo</span>`:``}
            ${r>0?`<span class="bill-hero-pill late">⚠ ${r} Nunggak</span>`:``}
          </div>
        </div>
        ${c||`<div class="phone-empty">Belum ada anak kos yang menempati kamar.</div>`}
      </div>
    `}var N={ujang:{id:`ujang`,label:`Kang Ujang`,base:u.staff.kangUjangMonthlySalary,min:3e5,max:9e5},rini:{id:`rini`,label:`Mbak Rini`,base:u.staff.mbakRiniMonthlySalary,min:35e4,max:1e6}};function P(e,t){let n=N[e];if(!Number.isFinite(t))return n.base;let r=Math.round(t/1e4)*1e4;return Math.max(n.min,Math.min(n.max,r))}function F(e,t){let n=e.staffSalary?.[t];return typeof n==`number`&&n>0?n:N[t].base}function I(e,t){let n=e.staffMorale?.[t];return typeof n==`number`?Math.max(0,Math.min(100,Math.round(n))):60}function L(e,t,n){e.staffSalary={...e.staffSalary??{},[t]:P(t,n)}}function R(e,t,n){let r=Math.max(0,Math.min(100,Math.round(n)));return e.staffMorale={...e.staffMorale??{},[t]:r},r}function ee(e,t){let n=[-.1,0,.1,.25].map(n=>P(e,t*(1+n)));return[...new Set(n)]}function te(e,t,n,r=Math.random){let i=F(e,t),a=I(e,t),o=P(t,n),s=i>0?(o-i)/i:0;if(s>0){let n=Math.min(40,Math.max(1,Math.round(s*120))),r=R(e,t,a+n);return L(e,t,o),{accepted:!0,salary:o,morale:r,moraleDelta:n,reason:`naik`}}if(s===0)return{accepted:!0,salary:i,morale:a,moraleDelta:0,reason:`tetap`};let c=-s,l=Math.min(.85,c*3+(a<50?.3:0));if(r()<l)return{accepted:!1,salary:i,morale:R(e,t,a-6),moraleDelta:-6,reason:`ditolak`};let u=-Math.min(30,Math.max(3,Math.round(c*90))),d=R(e,t,a+u);return L(e,t,o),{accepted:!0,salary:o,morale:d,moraleDelta:u,reason:`turun`}}function z(e,t){let n=I(e,t);return n>=85?.03:n>=65?.01:0}function B(e,t,n){let r=e.staffSalaryNegotiatedDay?.[t];if(typeof r!=`number`||!Number.isFinite(r))return{allowed:!0,daysLeft:0};let i=n-r;return i>=7?{allowed:!0,daysLeft:0}:{allowed:!1,daysLeft:Math.max(1,7-i)}}function ne(e,t,n){e.staffSalaryNegotiatedDay={...e.staffSalaryNegotiatedDay??{},[t]:n}}function re(e,t,n){return n<=(e.risk?.staffStrikeUntilDay??0)||n<=(e.staffStrikeDays?.[t]??0)}function ie(e,t,n){e.staffStrikeDays={...e.staffStrikeDays??{},[t]:n}}function ae(e,t){let n=I(e,t);return n>=60?0:n>=40?.05:n>=25?.15:.35}function oe(e){return e?.8:1}function V(e,t){let n=e===`laundry`?u.sideBusiness.laundrySupplyPackCost:u.sideBusiness.warungSupplyPackCost;return Math.round(n*oe(t))}function se(e,t){let n=e.bankHistory||[],r=[...n].reverse().slice(0,25),a=n.filter(e=>e.amount>0&&e.category===`sewa`).reduce((e,t)=>e+t.amount,0),o=n.filter(e=>e.amount>0&&e.category!==`sewa`).reduce((e,t)=>e+t.amount,0),s=e.totalSpent||n.filter(e=>e.amount<0).reduce((e,t)=>e+Math.abs(t.amount),0),l=e.totalEarned-s,d=!!e.promoDiscountActive,f=c(e.rating),p=e.rooms.filter(e=>e.tenant),m=p.filter(e=>e.furniture.ac).length,h=p.filter(e=>e.furniture.kipas||e.block===`B`).length,g=u.monthlyBills,_=g.baseElectricity+m*g.perAcElectricity+h*g.perFanOrTvElectricity,v=g.baseWater+p.length*g.perOccupiedRoomWater,y=(e.staffHired?F(e,`ujang`):0)+(e.laundryStaffHired&&e.sideBusiness===`laundry`?F(e,`rini`):0),b=_+v+g.rtAndTrashFee+y,x=e.risk,S=x?.loanBalance??0,C=x?.loanSource??`none`,w=x?.unpaidStaffSalary??0,T=V(`laundry`,!!e.story?.ucokCourierActive),E=V(`warung`,!!e.story?.ucokCourierActive),D=x?.criticalDebtStartDay==null?null:Math.max(0,u.debt.criticalDebtDays-(e.day-x.criticalDebtStartDay)),O=U(r),k=H({st:e,view:t,sewaIn:a,usahaIn:o,totalOut:s,netProfit:l,estMonthlyTotal:b,acCount:m,fanCount:h,estElec:_,estWater:v,mb:g,estStaff:y,laundryPackCost:T,warungPackCost:E,promoOn:d,tier:f,loanCardHtml:W(e,t,S,C,w,D,x,f,p),txHtml:O,history:r,risk:x});return`
      <div class="phone-app-header bank-header">
        <button id="phone-go-home" class="phone-back-btn">←</button>
        <div style="flex:1;min-width:0;">
          <div class="wa-chat-name">m-Banking</div>
          <div class="wa-chat-sub">${j(e.player.name)}</div>
        </div>
        <div class="shop-bal-pill">${i(e.money)}</div>
      </div>
      <div class="phone-sub-tabs bank-tabs">
        <button type="button" class="phone-sub-tab ${t.bankTab===`ringkasan`?`active`:``}" data-bank-tab="ringkasan">Ringkasan</button>
        <button type="button" class="phone-sub-tab ${t.bankTab===`pinjaman`?`active`:``}" data-bank-tab="pinjaman">Pinjaman${S>0?` <span class="sub-tab-dot danger">!</span>`:``}</button>
        <button type="button" class="phone-sub-tab ${t.bankTab===`mutasi`?`active`:``}" data-bank-tab="mutasi">Mutasi</button>
      </div>
      <div class="phone-scroll-body phone-clean-body">
        ${k}
      </div>
    `}function H(e){let{st:t,view:n,sewaIn:r,usahaIn:a,totalOut:o,netProfit:s,estMonthlyTotal:c,acCount:l,fanCount:d,estElec:f,estWater:p,mb:m,estStaff:h,laundryPackCost:g,warungPackCost:_,promoOn:v,tier:y,loanCardHtml:b,txHtml:x,history:S,risk:C}=e;return n.bankTab===`ringkasan`?`
          <div class="bank-card">
            <div class="bank-card-lbl">SALDO REKENING AKTIF</div>
            <div class="bank-card-bal">${i(t.money)}</div>
            <div class="bank-card-stats">
              <span>Masuk: <b>${i(t.totalEarned)}</b></span>
              <span>Keluar: <b>${i(o)}</b></span>
            </div>
          </div>
          <div class="bank-report-grid">
            <div class="bank-report-box">
              <div class="bank-report-lbl">Sewa Kos</div>
              <div class="bank-report-val in">+${i(r)}</div>
            </div>
            <div class="bank-report-box">
              <div class="bank-report-lbl">Usaha &amp; Bonus</div>
              <div class="bank-report-val in">+${i(a)}</div>
            </div>
            <div class="bank-report-box">
              <div class="bank-report-lbl">Laba Bersih</div>
              <div class="bank-report-val ${s>=0?`in`:`out`}">${s>=0?`+`:`−`}${i(Math.abs(s))}</div>
            </div>
          </div>
          <div class="bill-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">
              <strong style="font-size:12px;color:#0f172a;">⚡ Estimasi Tagihan (10 Hari)</strong>
              <span style="font-size:12px;font-weight:800;color:#1d4ed8;">${i(c)}/10 hari</span>
            </div>
            <div class="cal-detail-desc" style="line-height:1.55;">
              Listrik (${l} AC, ${d} Kipas): <b>${i(f)}</b> · Air: <b>${i(p)}</b><br/>
              Iuran RT: <b>${i(m.rtAndTrashFee)}</b>${h>0?` · Staf: <b>${i(h)}</b>`:``} · PBB/thn: <b>${i(m.annualPbbTax)}</b>
            </div>
          </div>
          ${t.sideBusiness===`none`?``:`<div class="bill-card" style="background:#ecfeff;border-color:#a5f3fc;">
                  <div style="font-weight:800;font-size:12px;color:#155e75;margin-bottom:4px;">📦 Stok Bahan Usaha (${t.story?.ucokCourierActive?`Diskon 20%!`:`Untung ±30%`})</div>
                  <div class="cal-detail-desc">
                    ${t.sideBusiness===`laundry`?`Stok Deterjen: <b>${C?.laundrySupplies??0} pakaian</b>`:`Stok Warung: <b>${C?.warungSupplies??0} porsi</b>`}
                  </div>
                  <button id="phone-buy-supplies" class="phone-shop-btn buy" style="margin-top:6px;width:100%;">
                    ${t.sideBusiness===`laundry`?`Beli Stok Deterjen +${u.sideBusiness.laundrySupplyPackUnits} pcs (${t.testMode?`GRATIS`:i(g)})`:`Beli Bahan Warung +${u.sideBusiness.warungSupplyPackUnits} porsi (${t.testMode?`GRATIS`:i(_)})`}
                  </button>
                </div>`}
          <div class="bank-promo-card ${v?`active`:``}">
            <div style="min-width:0;">
              <div class="phone-shop-card-name">Promo Diskon 15% Kamar</div>
              <div style="font-size:10.5px;color:#64748b;margin-top:2px;">${v?`Aktif — calon penyewa 2× lebih cepat!`:`Tarik calon penghuni 2× lebih cepat`}</div>
            </div>
            <button id="phone-toggle-promo" class="phone-shop-btn ${v?`done`:`buy`}" style="width:auto;padding:7px 12px;margin-top:0;">
              ${v?`Aktif ✓`:`Aktifkan`}
            </button>
          </div>
        `:n.bankTab===`pinjaman`?`
          ${b}
          <div class="bill-card" style="border-left:4px solid ${y.badgeColor};">
            <div class="cal-detail-top">
              <strong style="color:${y.badgeColor};">${y.label}</strong>
              <span style="font-size:11px;font-weight:700;color:#475569;">Reputasi ${t.reputation??60}/100</span>
            </div>
            <div class="cal-detail-desc">${y.effectsSummary}</div>
          </div>
        `:`
          <div class="phone-sub-heading" style="margin-top:0;">Riwayat Mutasi (${S.length})</div>
          ${x}
        `}function U(e){return e.length===0?`<div class="phone-empty">Belum ada mutasi transaksi rekening.</div>`:e.map(e=>`
              <div class="bank-tx-row">
                <div>
                  <div class="bank-tx-title">${e.title}</div>
                  <div class="bank-tx-sub">Hari ${e.day} · ${e.category.toUpperCase()}</div>
                </div>
                <div class="bank-tx-amt ${e.amount>=0?`in`:`out`}">
                  ${e.amount>=0?`+`:`−`}${i(Math.abs(e.amount))}
                </div>
              </div>
            `).join(``)}function W(e,t,n,r,a,o,s,c,l){return`
      <div class="bill-card" style="background:${n>0||e.money<0?`#fef2f2`:`#ffffff`};border-color:${n>0||e.money<0?`#fca5a5`:`#e2e8f0`};">
        <div style="font-weight:800;font-size:12.5px;color:${n>0||e.money<0?`#991b1b`:`#0f172a`};margin-bottom:4px;">
          🏦 Pinjaman &amp; Penyelamatan Kas ${o===null?``:`· KRITIS ${o} HARI LAGI!`}
        </div>
        <div class="cal-detail-desc">
          Utang Aktif: <b>${i(n)}</b>${n>0?` (${r===`rentenir`?`Rentenir 20%/bln`:r===`kur`?`KUR Ekspansi 5%/bln`:`Bank/RT 10%/bln`})`:` (Bebas utang)`}
        </div>
        ${a>0?`<div style="margin-top:6px;padding:7px 9px;border-radius:8px;background:#fef2f2;border:1px solid #fca5a5;color:#991b1b;font-size:11px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <span>⚠️ Tunggakan Gaji Staf: <b>${i(a)}</b></span>
                <button data-pay-staff-arrears="1" class="phone-shop-btn ${e.money>=a?`buy`:`locked`}" style="padding:4px 10px;font-size:11px;" ${e.money>=a?``:`disabled`}>Lunasi Gaji</button>
              </div>`:``}
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
          ${n>0?(()=>{let r=d(n),a=Math.min(n,Math.max(r,Math.round(n*.25/1e4)*1e4)),o=Math.min(n,Math.max(r,Math.round(n*.5/1e4)*1e4)),c=Math.min(n,Math.max(r,Math.min(Math.max(0,e.money),a))),l=!!s?.loanAutoDebit;return`
                    <div style="width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 9px;border-radius:9px;background:${l?`#f0fdf4`:`#f8fafc`};border:1px solid ${l?`#86efac`:`#cbd5e1`};margin-bottom:4px;">
                      <div style="font-size:11px;line-height:1.35;color:#1e293b;">
                        <b>Auto-Debit Bulanan:</b> <span style="color:${l?`#15803d`:`#64748b`};font-weight:800;">${l?`AKTIF`:`NONAKTIF`}</span><br/>
                        <span style="color:#64748b;font-size:10px;">Potong otomatis min. ${i(r)} tiap 30 hari jika saldo cukup</span>
                      </div>
                      <button type="button" id="phone-toggle-loan-autodebit" class="phone-shop-btn ${l?`buy`:``}" style="white-space:nowrap;width:auto;padding:5px 10px;font-size:11px;${l?`background:#16a34a;`:`background:#e2e8f0;color:#334155;`}">${l?`ON`:`OFF`}</button>
                    </div>
                    <button id="phone-repay-full" class="phone-shop-btn buy" style="flex:1;background:linear-gradient(135deg,#16a34a,#15803d);">Lunasin (${i(n)})</button>
                    <button id="phone-toggle-installment" class="phone-shop-btn" style="flex:1;background:${t.showInstallmentForm?`#0f172a`:`#ea580c`};color:#fff;">${t.showInstallmentForm?`Tutup Cicilan`:`Nyicil Utang`}</button>
                    ${t.showInstallmentForm?`
                          <div class="loan-installment-box" style="width:100%;margin-top:6px;padding:8px;border-radius:10px;background:#fff;border:1px solid #fecaca;">
                            <div style="font-size:11px;color:#475569;margin-bottom:5px;display:flex;justify-content:space-between;gap:6px;">
                              <span>Minimal cicil: <b style="color:#b91c1c;">${i(r)}</b></span>
                              <span>Kas: <b style="color:#0f172a;">${i(Math.max(0,e.money))}</b></span>
                            </div>
                            <div style="display:flex;gap:6px;align-items:center;">
                              <input id="phone-installment-input" type="number" inputmode="numeric" min="${r}" max="${n}" step="10000" value="${c}" style="flex:1;min-width:0;padding:7px 9px;border:1.5px solid #cbd5e1;border-radius:8px;font-size:13px;font-weight:700;color:#0f172a;" />
                              <button id="phone-repay-custom" class="phone-shop-btn buy" style="white-space:nowrap;width:auto;padding:8px 12px;">Bayar Cicilan</button>
                            </div>
                            <div style="display:flex;gap:5px;margin-top:6px;">
                              <button type="button" class="loan-quick-chip" data-cicil="${r}">Min (${i(r)})</button>
                              <button type="button" class="loan-quick-chip" data-cicil="${a}">25%</button>
                              <button type="button" class="loan-quick-chip" data-cicil="${o}">50%</button>
                            </div>
                          </div>
                        `:``}
                  `})():c.loanAllowed?`${!e.upgrades.lantai_2&&l.length>=3?`<button id="phone-loan-kur" class="phone-shop-btn buy" style="flex:1;background:linear-gradient(135deg,#15803d,#16a34a);">🏗️ KUR Lantai 2 +Rp 2.500.000 (5%/bln)</button>`:``}<button id="phone-loan-bank" class="phone-shop-btn buy" style="flex:1;">Pinjam Bank +${i(u.debt.bankLoanAmount)} (10%/bln)</button>`:`<button id="phone-loan-shark" class="phone-shop-btn buy" style="flex:1;background:#b91c1c;">Bank Menolak! Pinjam Rentenir +${i(u.debt.sharkLoanAmount)} (20%/bln)</button>`}
        </div>
        ${e.money<0||o!==null||n>0?`<div style="display:flex;gap:5px;flex-wrap:wrap;margin-top:7px;">
                <button id="phone-emg-sell" class="phone-shop-btn" style="flex:1;background:#f59e0b;color:#fff;font-size:10.5px;">Jual Barang (50%)</button>
                <button id="phone-emg-daily" class="phone-shop-btn" style="flex:1;background:#0284c7;color:#fff;font-size:10.5px;">Sewa Harian</button>
                <button id="phone-emg-advance" class="phone-shop-btn" style="flex:1;background:#7c3aed;color:#fff;font-size:10.5px;">Bayar Muka</button>
              </div>`:``}
      </div>
    `}var G=[`Senin`,`Selasa`,`Rabu`,`Kamis`,`Jumat`,`Sabtu`,`Minggu`],K=[`Sen`,`Sel`,`Rab`,`Kam`,`Jum`,`Sab`,`Min`];function q(e){let t=((e-1)%7+7)%7;return{dayName:G[t],dayShort:K[t],weekdayIndex:t}}function J(e){let t=Math.floor((e-1)/30),n=(e-1)%30+1,r=[`Januari`,`Februari`,`Maret`,`April`,`Mei`,`Juni`,`Juli`,`Agustus`,`September`,`Oktober`,`November`,`Desember`],i=q(n);return{date:n,monthName:r[t%12],monthNum:t+1,dayName:i.dayName,dayShort:i.dayShort,weekdayIndex:i.weekdayIndex}}function Y(e){let t=[];return e===1&&t.push({title:`Hari Gajian & Awal Bulan`,desc:`Awal bulan! Penghuni biasanya siap melunasi sewa bulanan tepat waktu.`,badge:`Gajian`}),(e===6||e===13||e===20||e===27)&&t.push({title:`Malam Minggu Rame`,desc:`Suasana kos lebih ramai & rawan ada tamu lewat jam malam di teras.`,badge:`Mingguan`}),(e===7||e===14||e===21||e===28)&&t.push({title:`Kerja Bakti RT 04`,desc:`Sapuin sampah di halaman & depan gerbang biar kos bersih & Rating naik!`,badge:`RT 04`}),e===15&&t.push({title:`Inspeksi Pak RT Hendra`,desc:`Pak RT keliling cek kerapian lingkungan & ketertiban kos-kosan.`,badge:`Event`}),e===25&&t.push({title:`Evaluasi Fasilitas Kamar`,desc:`Cocok untuk cat ulang & tambah furnitur di Toko Online agar tarif sewa naik.`,badge:`Tips`}),t}function ce(e,t){let n=J(e.day);(t===null||t<1||t>30)&&(t=n.date);let r=t,a=u.rentAndArrears.fleeAfterLateDays,s=new Map;e.rooms.forEach((t,n)=>{if(!t.tenant)return;let r=t.tenant,i=r.nextBillDay??e.day,a=(i-1)%30+1,c=r.agreedRent||o(t.furniture,t.wallPaint,e.upgrades.fasad_mewah,e.kosTheme),l=s.get(a)||[];l.push({roomIdx:n,roomId:t.id,name:r.name,rent:c,status:r.rentStatus,remain:i-e.day,lateDays:Math.max(1,r.missedPayments??1)}),s.set(a,l)});let c=``;for(let e=1;e<=30;e++){let t=e===n.date,i=e===r,a=s.get(e),o=Y(e),l=!!(a&&a.length>0),u=o.length>0,d=(e-1)%7==6;c+=`
        <button type="button" class="cal-cell ${t?`today`:``} ${i?`selected`:``} ${l?`has-due`:``} ${u?`has-event`:``} ${d?`is-sunday`:``}" data-cal-date="${e}">
          <span class="cal-num">${e}</span>
          <span class="cal-markers">
            ${l?`<span class="cal-mark-due" title="${a.length} tagihan sewa"></span>`:``}
            ${u?`<span class="cal-mark-event" title="${o[0].title}"></span>`:``}
          </span>
        </button>
      `}let l=K.map((e,t)=>`<span class="cal-weekday ${t===6?`is-sunday`:``}">${e}</span>`).join(``),d=q(r),f=s.get(r)||[],p=Y(r),m=``;return p.length>0&&(m+=p.map(e=>`
          <div class="cal-detail-item event">
            <div class="cal-detail-top">
              <strong>${e.title}</strong>
              <span class="cal-pill event">${e.badge}</span>
            </div>
            <div class="cal-detail-desc">${e.desc}</div>
          </div>
        `).join(``)),f.length>0&&(m+=f.map(e=>`
          <div class="cal-detail-item due">
            <div class="cal-detail-top">
              <strong>Tagihan Kamar ${e.roomId} · ${e.name}</strong>
              <span class="cal-pill due">${i(e.rent)}</span>
            </div>
            <div class="cal-detail-foot">
              <span>${e.status===`late`?`Nunggak ${Math.min(e.lateDays,a)}/${a} hari`:e.status===`due`||e.remain<=0?`Jatuh tempo hari ini`:`Jatuh tempo ${e.remain} hari lagi`}</span>
              <button type="button" class="cal-remind-btn" data-cal-remind="${e.roomIdx}">Ingatkan WA</button>
            </div>
          </div>
        `).join(``)),m||=`<div class="cal-detail-empty">Tidak ada jadwal event atau tagihan sewa di tanggal ${r}.</div>`,{html:`
      <div class="phone-app-header cal-header">
        <button id="phone-go-home" class="phone-back-btn">←</button>
        <div>
          <div class="wa-chat-name">${n.monthName} (Bulan ${n.monthNum})</div>
          <div class="wa-chat-sub">${n.dayName}, ${n.date} ${n.monthName} · Klik tanggal</div>
        </div>
      </div>
      <div class="phone-scroll-body">
        <div class="cal-legend">
          <span><i class="cal-mark-due"></i> Tagihan Sewa</span>
          <span><i class="cal-mark-event"></i> Event Kos</span>
          <span><i class="cal-mark-today"></i> Hari Ini</span>
        </div>
        <div class="cal-weekdays">${l}</div>
        <div class="cal-grid">${c}</div>
        <div class="cal-detail-card">
          <div class="cal-detail-head">
            <span>${d.dayName}, ${r} ${n.monthName}</span>
            ${r===n.date?`<span class="cal-today-tag">Hari Ini</span>`:``}
          </div>
          ${m}
        </div>
      </div>
    `,selectedCalDate:r}}function le(e,t){let n=(e.whatsappMessages||[]).filter(e=>!e.read).length,r=e.rooms.filter(e=>e.tenant&&(e.tenant.rentStatus===`due`||e.tenant.rentStatus===`late`)).length,i=h(e),a=new Set(i.claimedAchievements||[]),o=b.filter(t=>!a.has(t.id)&&t.isUnlocked(e)).length,s=J(e.day),c=e.rooms.filter(e=>!!e.tenant).length,l=e.rooms.length,u=e.weather===`rain`?`Hujan`:e.weather===`snow`?`Salju`:`Cerah`,d=j(e.kosName||`Kos Berkah`),f=t.phoneTheme,p=typeof localStorage>`u`||localStorage.getItem(`juragan_kos_phone_tour_v1`)!==`1`||t.showPhoneGuide?`
          <div class="phone-guide-card">
            <h4>Panduan Fitur HP Juragan</h4>
            <ul class="phone-guide-list">
              <li><b>Kalender:</b> Lihat jadwal event RT &amp; tanggal jatuh tempo sewa (tiap tanggal bisa diklik).</li>
              <li><b>WhatsApp:</b> Baca chat, kabar, &amp; keluhan dari anak kos.</li>
              <li><b>Tagihan:</b> Cek siapa yang jatuh tempo sewa &amp; kirim pengingat WA.</li>
              <li><b>m-Banking:</b> Cek saldo, riwayat kas, &amp; cicil/lunasi pinjaman.</li>
              <li><b>Toko Online:</b> Beli kasur, AC, cat, kamar mandi, Peliharaan (Kucing / Anjing Pug), Staf Kang Ujang, &amp; renovasi besar.</li>
              <li><b>Kamar Kos:</b> Cek status semua kamar, penyewa, harga sewa, &amp; kondisi fasilitas.</li>
              <li><b>Rival &amp; Prestasi:</b> Saingi Juragan Somad &amp; klaim bonus uang prestasi!</li>
            </ul>
            <button type="button" class="phone-guide-btn" id="btn-dismiss-phone-guide">Paham, Mulai Pakai HP!</button>
          </div>
        `:``,m={st:e,theme:f,cal:s,weatherLabel:u,kosTitle:d,occCount:c,totalRooms:l,unreadWa:n,dueCount:r,claimableAchCount:o,svgWa:`<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M18 4.5C10.55 4.5 4.5 10.35 4.5 17.56c0 2.66.83 5.14 2.25 7.2L5.2 30.8l6.3-1.62A13.6 13.6 0 0 0 18 30.62c7.45 0 13.5-5.85 13.5-13.06C31.5 10.35 25.45 4.5 18 4.5Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/><path d="M14.3 12.6c-.35-.75-.72-.77-1.05-.78h-.9c-.32 0-.82.12-1.25.6-.43.47-1.64 1.6-1.64 3.9s1.68 4.52 1.91 4.83c.24.31 3.24 5.15 8.01 7.01 3.96 1.55 4.77 1.24 5.63 1.16.86-.08 2.77-1.13 3.16-2.22.39-1.09.39-2.03.27-2.22-.12-.2-.43-.31-.9-.55-.47-.23-2.77-1.36-3.2-1.52-.43-.16-.74-.23-1.05.24-.31.47-1.21 1.52-1.48 1.83-.27.31-.55.35-1.01.12-.47-.24-1.98-.73-3.77-2.32-1.39-1.24-2.34-2.77-2.61-3.24-.27-.47-.03-.72.2-.95.21-.21.47-.55.7-.82.24-.27.31-.47.47-.78.16-.31.08-.58-.04-.82-.12-.23-1.02-2.53-1.43-3.44Z" fill="#fff"/></svg>`,svgCal:`<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><rect x="5" y="7" width="26" height="24" rx="5" fill="#fff" fill-opacity="0.2" stroke="#fff" stroke-width="2.2"/><path d="M5 13.5h26" stroke="#fff" stroke-width="2.2"/><path d="M12 4.5v5M24 4.5v5" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><text x="18" y="25.5" text-anchor="middle" fill="#fff" font-size="11.5" font-weight="800" font-family="system-ui, sans-serif">${s.date}</text></svg>`,svgBill:`<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M8 5.5h20a1.5 1.5 0 0 1 1.5 1.5v23.5l-3.8-2.4-3.8 2.4-3.9-2.4-3.9 2.4-3.8-2.4-3.8 2.4V7A1.5 1.5 0 0 1 8 5.5Z" fill="#fff" fill-opacity="0.2" stroke="#fff" stroke-width="2.1" stroke-linejoin="round"/><path d="M12 12.5h12M12 17.5h8M12 22.5h10" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><circle cx="24.5" cy="18.5" r="4.2" fill="#fde047" stroke="#fff" stroke-width="1.4"/></svg>`,svgBank:`<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M18 5.5 5.5 12v2.5h25V12L18 5.5Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1" stroke-linejoin="round"/><path d="M9.5 15v10.5M15 15v10.5M21 15v10.5M26.5 15v10.5" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><rect x="5.5" y="26.5" width="25" height="3.5" rx="1.5" fill="#fff"/></svg>`,svgShop:`<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M8.5 13h19l-1.6 16.5a2.2 2.2 0 0 1-2.2 2H12.3a2.2 2.2 0 0 1-2.2-2L8.5 13Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/><path d="M13 13v-2.2a5 5 0 0 1 10 0V13" stroke="#fff" stroke-width="2.3" stroke-linecap="round"/><path d="M14.5 19.5h7M18 16v7" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>`,svgRooms:`<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M6 16.5 18 7l12 9.5v12.5a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V16.5Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/><path d="M14.5 31v-8.5h7V31" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/></svg>`,svgRival:`<svg viewBox="0 0 36 36" width="26" height="26" fill="none"><path d="M12 7h12v7a6 6 0 0 1-12 0V7Z" fill="#fff" fill-opacity="0.22" stroke="#fff" stroke-width="2.1"/><path d="M12 10H8.5a3 3 0 0 0 3.5 5M24 10h3.5a3 3 0 0 1-3.5 5M18 20v5.5M13 28.5h10" stroke="#fff" stroke-width="2.1" stroke-linecap="round"/></svg>`};return`
      <div class="phone-home theme-${f}">
        ${p}
        ${ue(m)}
        ${de(m)}
        <div class="phone-bottom-dock">
          <div class="phone-theme-switcher" role="group" aria-label="Pilih Tema HP">
            <span class="phone-theme-lbl">Tema</span>
            <button type="button" class="phone-theme-chip ${f===`glass`?`active`:``}" data-phone-theme="glass">Glass</button>
            <button type="button" class="phone-theme-chip ${f===`daylight`?`active`:``}" data-phone-theme="daylight">Daylight</button>
            <button type="button" class="phone-theme-chip ${f===`superapp`?`active`:``}" data-phone-theme="superapp">Pro</button>
          </div>
          <div class="phone-quick-note">
            <div class="phone-quick-text">
              <div class="phone-quick-title">Panduan HP Juragan</div>
              <div class="phone-quick-sub">Tips belanja, tagihan &amp; keluhan anak kos</div>
            </div>
            <button type="button" class="phone-help-link" id="btn-open-phone-guide">Lihat</button>
          </div>
        </div>
      </div>
    `}function ue(e){let{st:t,theme:n,cal:r,weatherLabel:a,kosTitle:o,occCount:s,totalRooms:c,unreadWa:l}=e;return n===`superapp`?`
          <div class="phone-hero-widget">
            <div class="phone-hero-top">
              <div class="phone-hero-date">${r.dayName}, ${r.date} ${r.monthName} · Hari ${t.day} · ${a}</div>
              <span class="phone-hero-rating">★ ${t.rating.toFixed(1)}</span>
            </div>
            <div class="phone-hero-bal">${i(t.money)}</div>
            <div class="phone-hero-meta">${o} · ${s}/${c} Kamar Terisi</div>
          </div>
        `:n===`glass`?`
          <div class="phone-hero-widget">
            <div class="phone-hero-top">
              <div class="phone-hero-date">${r.dayName}, ${r.date} ${r.monthName} · Hari ${t.day} · ${a}</div>
              <span class="phone-hero-rating">★ ${t.rating.toFixed(1)}</span>
            </div>
            <div class="phone-hero-kos">${o}</div>
            <div class="phone-hero-bal">${i(t.money)}</div>
            <div class="phone-hero-meta">
              <span>${s}/${c} Kamar</span>
              <span>·</span>
              <span>${l>0?`${l} WA Baru`:`Semua WA Terbaca`}</span>
            </div>
          </div>
        `:`
          <div class="phone-hero-widget">
            <div class="phone-hero-top">
              <div class="phone-hero-date">${r.dayName}, ${r.date} ${r.monthName} · Hari ${t.day}</div>
              <span class="phone-hero-rating">${a} · ★ ${t.rating.toFixed(1)}</span>
            </div>
            <div class="phone-hero-kos">Dompet ${o}</div>
            <div class="phone-hero-bal">${i(t.money)}</div>
            <div class="phone-hero-meta">${s}/${c} Kamar Terisi${l>0?` · ${l} WA Baru`:``}</div>
          </div>
        `}function de(e){let{theme:t,unreadWa:n,dueCount:r,claimableAchCount:i,occCount:a,totalRooms:o,svgWa:s,svgCal:c,svgBill:l,svgBank:u,svgShop:d,svgRooms:f,svgRival:p}=e;return t===`superapp`?`
          <div class="phone-app-quick-row">
            <button class="phone-app-icon phone-app-mini" data-app="wa">
              <span class="phone-app-glyph app-wa" aria-hidden="true">${s}</span>
              ${n>0?`<span class="phone-app-badge">${n}</span>`:``}
              <span class="phone-app-label">WA</span>
            </button>
            <button class="phone-app-icon phone-app-mini" data-app="calendar">
              <span class="phone-app-glyph app-cal" aria-hidden="true">${c}</span>
              <span class="phone-app-label">Kalender</span>
            </button>
            <button class="phone-app-icon phone-app-mini" data-app="billing">
              <span class="phone-app-glyph app-bill" aria-hidden="true">${l}</span>
              ${r>0?`<span class="phone-app-badge">${r}</span>`:``}
              <span class="phone-app-label">Tagihan</span>
            </button>
            <button class="phone-app-icon phone-app-mini" data-app="bank">
              <span class="phone-app-glyph app-bank" aria-hidden="true">${u}</span>
              <span class="phone-app-label">Bank</span>
            </button>
          </div>
          <div class="phone-app-feature-row">
            <button class="phone-app-feature app-shop" data-app="shop">
              <span class="phone-app-feature-ico" aria-hidden="true">${d}</span>
              <span class="phone-app-feature-title">Toko Online</span>
              <span class="phone-app-feature-sub">Furnitur, Cat, Pet &amp; Renovasi</span>
            </button>
            <button class="phone-app-feature app-rival" data-app="rival">
              ${i>0?`<span class="phone-app-badge">${i}</span>`:``}
              <span class="phone-app-feature-ico" aria-hidden="true">${p}</span>
              <span class="phone-app-feature-title">Rival &amp; Misi</span>
              <span class="phone-app-feature-sub">Saingi Somad &amp; Klaim Bonus</span>
            </button>
            <button class="phone-app-feature app-rooms" data-app="rooms">
              <span class="phone-app-feature-ico" aria-hidden="true">${f}</span>
              <span class="phone-app-feature-title">Kamar Kos</span>
              <span class="phone-app-feature-sub">${a}/${o} Kamar Terisi</span>
            </button>
          </div>
        `:`
          <div class="phone-app-grid">
            <button class="phone-app-icon" data-app="wa">
              <span class="phone-app-glyph app-wa" aria-hidden="true">${s}</span>
              ${n>0?`<span class="phone-app-badge">${n}</span>`:``}
              <span class="phone-app-label">WhatsApp</span>
            </button>
            <button class="phone-app-icon" data-app="calendar">
              <span class="phone-app-glyph app-cal" aria-hidden="true">${c}</span>
              <span class="phone-app-label">Kalender</span>
            </button>
            <button class="phone-app-icon" data-app="billing">
              <span class="phone-app-glyph app-bill" aria-hidden="true">${l}</span>
              ${r>0?`<span class="phone-app-badge">${r}</span>`:``}
              <span class="phone-app-label">Tagihan</span>
            </button>
            <button class="phone-app-icon" data-app="bank">
              <span class="phone-app-glyph app-bank" aria-hidden="true">${u}</span>
              <span class="phone-app-label">m-Banking</span>
            </button>
            <button class="phone-app-icon" data-app="shop">
              <span class="phone-app-glyph app-shop" aria-hidden="true">${d}</span>
              <span class="phone-app-label">Toko Online</span>
            </button>
            <button class="phone-app-icon" data-app="rooms">
              <span class="phone-app-glyph app-rooms" aria-hidden="true">${f}</span>
              <span class="phone-app-label">Kamar Kos</span>
            </button>
            <button class="phone-app-icon" data-app="rival">
              <span class="phone-app-glyph app-rival" aria-hidden="true">${p}</span>
              ${i>0?`<span class="phone-app-badge">${i}</span>`:``}
              <span class="phone-app-label">Rival &amp; Misi</span>
            </button>
          </div>
        `}function X(e){let t=e.rooms.filter(e=>e.tenant!==null).length,n=e.kosName||`Kos Sejahtera`,r=[];if(e.risk?.badReviewPenaltyUntilDay&&e.day<=e.risk.badReviewPenaltyUntilDay&&r.push(`Grup WA Kampung RT 04: "Hati-hati ngekos di ${n}, katanya juragannya galak suka tagih paksa!"`),e.day>=4&&!e.story?.kosMelatiBought&&!e.story?.kosMelatiDefeated?r.push(`Gosip Seberang Jalan: "Kos Melati baru buka pasang tarif murah banget! Katanya siap rebut anak kos ${n}."`):e.story?.kosMelatiBought&&r.push(`Kabar Kampung: "Keren! Lahan Kos Melati di seberang resmi diakuisisi ${n}!"`),e.upgrades.kolam_mewah&&r.push(`Koran RT 04: "Kolam Koi Marmer di halaman ${n} viral di grup ibu-ibu, katanya berasa staycation!"`),e.rating>=4.4&&t>=5?r.push(`Gosip Warung Kopi: "Juragan Somad terlihat melongo melihat antrean pencari kamar di depan ${n}."`):e.day>=2&&t<3&&r.push(`Obrolan Pos Ronda: "Katanya Juragan Somad lagi sombong, tapi warga yakin ${n} bakal segera bangkit!"`),e.upgrades.blok_b_lantai_2?r.push(`Berita Kecamatan: "Ekspansi 12 kamar ${n} bikin kawasan sekitar makin hidup dan ramah mahasiswa."`):e.upgrades.lahan_baru?r.push(`Gosip Tetangga: "Wah, ${n} resmi beli lahan sebelah! Makin luas aja kerajaan kosannya."`):e.upgrades.lantai_2&&r.push(`Obrolan Pagi: "Lantai 2 ${n} sekarang kelihatan gagah dari jalan raya!"`),e.sideBusiness===`warung`?r.push(`Kabar Kuliner: "Masakan Warung depan ${n} laris manis, banyak warga mampir pas jam makan siang."`):e.sideBusiness===`laundry`&&r.push(`Kabar Warga: "Laundry Kiloan di ${n} wangi banget, pelanggan setia terus berdatangan."`),e.hasPetCat&&e.hasPetDog){let t=e.petCatName||`Kucing`,i=e.petDogName||`Pug`;r.push(`Info Imut RT: "${t} & ${i} jadi duo maskot kesayangan warga yang lewat depan ${n}!"`)}return e.weather===`snow`?`Warta Kampung RT 04: Fenomena langka! Musim salju turun menyelimuti ${e.kosName||`Kos Berkah`} — warga & anak kos ramai foto bareng pohon pinus bersalju!`:(e.weather===`rain`&&r.push(`Cuaca Kampung: "Hujan rintik bikin suasana teras ${n} adem, anak kos pada asyik ngopi di kamar."`),r.length===0&&r.push(`Kabar RT 04: "Warga mulai melirik ${n} yang pelan-pelan makin bersih dan terawat."`),r[e.day%r.length])}function fe(e,t){let n=m(e),r=h(e),i=new Set(r.claimedAchievements||[]),a=b.map(t=>({ach:t,claimed:i.has(t.id),unlocked:t.isUnlocked(e)})),o=[...a].sort((e,t)=>{let n=e=>e.unlocked&&!e.claimed?0:e.claimed?2:1;return n(e)-n(t)}),s=a.filter(e=>!e.claimed).length,l=a.filter(e=>e.claimed).length,u=me(o.filter(e=>t.rivalAchTab===`active`?!e.claimed:t.rivalAchTab!==`claimed`||e.claimed)),d=c(e.rating),f=he(e,r),p=ge(e,n),g=a.filter(e=>e.unlocked&&!e.claimed).length,_=pe({st:e,view:t,rival:n,tier:d,sp:r,achRows:u,arcBadges:f,buyMelatiBtn:p,activeCount:s,claimedCount:l});return`
      <div class="phone-app-header rival-header">
        <button id="phone-go-home" class="phone-back-btn">←</button>
        <div style="flex:1;min-width:0;">
          <div class="wa-chat-name">Rival &amp; Prestasi</div>
        </div>
        <div class="shop-bal-pill">★ ${e.rating.toFixed(2)}</div>
      </div>
      <div class="phone-sub-tabs rival-tabs">
        <button type="button" class="phone-sub-tab ${t.rivalTab===`rival`?`active`:``}" data-rival-tab="rival">Rival</button>
        <button type="button" class="phone-sub-tab ${t.rivalTab===`cerita`?`active`:``}" data-rival-tab="cerita">Cerita</button>
        <button type="button" class="phone-sub-tab ${t.rivalTab===`prestasi`?`active`:``}" data-rival-tab="prestasi">Prestasi${g>0?` <span class="sub-tab-dot">${g}</span>`:``}</button>
      </div>
      <div class="phone-scroll-body phone-clean-body">
        ${_}
      </div>
    `}function pe(e){let{st:t,view:n,rival:r,tier:a,sp:o,achRows:s,arcBadges:c,buyMelatiBtn:l,activeCount:u,claimedCount:d}=e;return n.rivalTab===`rival`?`
          <div class="bill-card" style="background:linear-gradient(135deg,#eef2ff,#f5f3ff);border-color:#c4b5fd;">
            <div class="cal-detail-top">
              <strong>${j(t.kosName||`Kos Berkah`)} vs ${j(r.rivalKosName)}</strong>
              <span class="cal-pill ${r.isWinning?`event`:`due`}">${r.bought?`Diakuisisi!`:r.isWinning?`Unggul!`:`Tertinggal`}</span>
            </div>
            <div class="rival-vs-grid">
              <div class="rival-vs-col">
                <div class="rival-vs-lbl">Kos Kamu</div>
                <div class="rival-vs-val">★ ${t.rating.toFixed(2)}</div>
                <div class="rival-vs-sub">${r.playerOccupied} penghuni · Skor ${r.playerScore}</div>
              </div>
              <div class="rival-vs-col">
                <div class="rival-vs-lbl">${j(r.rivalName)}</div>
                <div class="rival-vs-val">★ ${r.rivalRating.toFixed(2)}</div>
                <div class="rival-vs-sub">${r.rivalOccupied} penghuni · ${i(r.rivalRent)}/10 hari</div>
              </div>
            </div>
            ${l}
          </div>
          <div class="bill-card" style="border-left:4px solid ${a.badgeColor};">
            <div class="cal-detail-top">
              <strong style="color:${a.badgeColor};">${a.label}</strong>
              <span class="bill-badge" style="background:${a.badgeColor};color:#fff;">Reputasi ${t.reputation??60}/100</span>
            </div>
            <div class="cal-detail-desc">${a.effectsSummary}</div>
          </div>
          <div class="bill-card" style="background:#fffbeb;border-color:#fde68a;">
            <div style="font-weight:800;font-size:12px;color:#92400e;margin-bottom:3px;">📰 Gosip Kampung RT 04</div>
            <div class="cal-detail-desc" style="color:#78350f;">${X(t)}</div>
          </div>
          ${(()=>{let e=t.cariKosReviews||[],n=e.length===0?`<div class="phone-empty" style="padding:10px;">Belum ada ulasan CariKos. Layani penghuni dengan baik agar review bintang 5 bermunculan!</div>`:e.slice(0,6).map(e=>`
                    <div class="cal-detail-card" style="background:#ffffff;border-color:#e7e5e4;margin-bottom:6px;padding:9px 11px;">
                      <div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:700;color:#1c1917;">
                        <span>${e.author} · <span style="color:#0284c7;">${e.tag}</span></span>
                        <span style="color:#d97706;">${`★`.repeat(e.stars)}${`☆`.repeat(5-e.stars)}</span>
                      </div>
                      <div style="font-size:11.5px;color:#57534e;margin-top:3px;">"${e.text}"</div>
                    </div>
                  `).join(``);return`<div class="phone-sub-heading">Review CariKos (${t.rating.toFixed(2)}★)</div>${n}`})()}
        `:n.rivalTab===`cerita`?`
          <div class="bill-card">
            <div style="font-weight:800;font-size:12px;color:#0f172a;margin-bottom:6px;">📖 Cerita Pribadi Anak Kos (${o.completedCharacterArcs?.length??0}/${Object.keys(p).length})</div>
            ${c}
          </div>
          <div class="bill-card">
            <div style="font-weight:800;font-size:12px;color:#0f172a;margin-bottom:6px;">🏁 Koleksi Ending (${o.seenEndings?.length??0}/${v.length})</div>
            ${v.map(e=>{let t=(o.seenEndings??[]).includes(e.id);return`<div style="display:flex;gap:7px;padding:5px 0;border-bottom:1px dashed #e2e8f0;font-size:11.5px;color:${t?`#166534`:`#78716c`};">
                <span>${t?`✅`:`🔒`}</span>
                <div><b>${t?e.title:`Ending belum tercapai`}</b><div style="font-size:11px;color:#57534e;">${t?`Sudah tercapai`:e.hint}</div></div>
              </div>`}).join(``)}
          </div>
          <div class="bill-card">
            <div style="font-weight:800;font-size:12px;color:#0f172a;margin-bottom:6px;">🎓 Alumni Kos (${o.alumni?.length??0})</div>
            ${(o.alumni?.length??0)===0?`<div style="font-size:11.5px;color:#78716c;">Belum ada alumni. Penghuni yang pindah baik-baik akan tercatat di sini &amp; merekomendasikan kos.</div>`:(o.alumni??[]).slice(-6).reverse().map(e=>`<div style="display:flex;justify-content:space-between;font-size:11.5px;color:#44403c;padding:4px 0;border-bottom:1px dashed #e2e8f0;">
                        <b>${j(e.name)}</b><span>K.${e.roomId} · Hari ${e.day}</span>
                      </div>`).join(``)}
          </div>
        `:`
          ${(()=>{let e=t.activeSeasonEvent,n=t.weeklyChallenge;return`${e?`<div class="cal-detail-card" style="background:#eff6ff;border-color:#93c5fd;margin-bottom:8px;">
                  <div class="cal-detail-title" style="color:#1e3a8a;">Event Musiman: ${e.label}</div>
                  <div class="cal-detail-desc" style="color:#1e40af;">${e.desc}</div>
                  ${e.kind===`lebaran`&&!e.thrPaid?`<button id="phone-pay-thr" class="phone-shop-btn buy" style="margin-top:6px;width:100%;">Bagi THR Lebaran (Rp 150.000 · +0,20★)</button>`:``}
                </div>`:``}${n?`<div class="cal-detail-card" style="background:#f0fdf4;border-color:#86efac;margin-bottom:8px;">
                  <div class="cal-detail-title" style="color:#166534;">Target Mingguan #${n.week} (${n.progress}/${n.target})</div>
                  <div class="cal-detail-desc" style="color:#15803d;">${n.title} · Hadiah: <b>${n.rewardLabel}</b></div>
                  ${n.claimed?`<div style="font-size:11px;font-weight:700;color:#15803d;margin-top:4px;">Sudah diklaim!</div>`:n.progress>=n.target?`<button id="phone-claim-weekly" class="phone-shop-btn buy" style="margin-top:6px;width:100%;">Klaim Hadiah Mingguan</button>`:``}
                </div>`:``}`})()}
          <div class="shop-tabs" style="margin:2px 0 8px;">
            <button type="button" class="shop-tab ${n.rivalAchTab===`active`?`active`:``}" data-ach-tab="active">Aktif (${u})</button>
            <button type="button" class="shop-tab ${n.rivalAchTab===`claimed`?`active`:``}" data-ach-tab="claimed">Selesai (${d})</button>
            <button type="button" class="shop-tab ${n.rivalAchTab===`all`?`active`:``}" data-ach-tab="all">Semua</button>
          </div>
          ${s}
        `}function me(e){return e.length>0?e.map(({ach:e,claimed:t,unlocked:n})=>{let r=t?`<span class="bill-badge ok">Diklaim</span>`:n?`<button type="button" class="cal-remind-btn" style="background:#f59e0b;" data-claim-ach="${e.id}">Klaim +${i(e.rewardMoney)}</button>`:`<span class="bill-badge" style="background:#e2e8f0;color:#475569;">Terkunci</span>`;return`
        <div class="bill-card" style="${n&&!t?`border-color:#f59e0b;background:#fffbeb;`:``}">
          <div class="cal-detail-top">
            <strong>${e.title}</strong>
            ${r}
          </div>
          <div class="cal-detail-desc">${e.desc} · Hadiah +${i(e.rewardMoney)} &amp; +${e.rewardRating.toFixed(2)}★</div>
        </div>
      `}).join(``):`<div class="bill-card" style="text-align:center;color:#64748b;">Semua pencapaian di kategori ini sudah tuntas!</div>`}function he(e,t){return[`dimas`,`sari`,`ucok`,`rina_tono`,`mbah_darmi`].map(n=>{let r=p[n],i=t.completedCharacterArcs?.includes(n),a=t.failedCharacterArcs?.includes(n),o=e.rooms.find(e=>e.tenant?.storyArcId===n),s=o?.tenant?.storyArcStep??0,c=i?`Selesai ✓`:a?`Gagal ✕`:o?`Kamar ${o.id} · ${s}/3`:`Belum datang`;return`<div style="display:flex;justify-content:space-between;font-size:11.5px;padding:3px 0;border-bottom:1px dashed #e2e8f0;"><span><b>${r.name}</b> (${r.roleLabel})</span><span style="color:${i?`#15803d`:a?`#dc2626`:`#475569`};font-weight:700;">${c}</span></div>`}).join(``)}function ge(e,t){return t.kosMelatiActive&&!t.bought?`<button type="button" id="phone-buy-melati" class="phone-shop-btn buy" style="margin-top:8px;width:100%;">Beli Lahan Kos Melati (${e.testMode?`GRATIS · Mode Tes`:i(u.kosMelati.buyoutPrice)})</button>`:t.bought?`<div style="margin-top:6px;font-size:11.5px;font-weight:700;color:#15803d;">✓ Lahan Kos Melati resmi milikmu!</div>`:``}function _e(e,t){let n=t.state,r=e.target instanceof Element?e.target:e.target?.parentElement??null;if(!n||!r)return;let i={host:t,st:n,pick:e=>{let n=r.closest(e);return n&&t.screenEl.contains(n)?n:null},click:()=>A.playClick(),goHome:()=>{t.activeTab=`home`,t.activeWaMsgId=null,t.render()}};ve(i)||ye(i)||be(i)||xe(i)||Se(i)||Ce(i)||we(i)||Te(i)}function ve(e){let{host:t,st:n,pick:r,click:i,goHome:a}=e;if(r(`#phone-go-home`))return i(),a(),!0;if(r(`#btn-dismiss-phone-guide`)){i();try{localStorage.setItem(`juragan_kos_phone_tour_v1`,`1`)}catch{}return t.showPhoneGuide=!1,t.render(),!0}return r(`#btn-open-phone-guide`)?(i(),t.showPhoneGuide=!0,t.render(),!0):r(`#btn-toggle-wa-guide`)?(i(),t.showWaGuide=!t.showWaGuide,t.render(),!0):r(`#btn-dismiss-wa-guide`)?(i(),t.showWaGuide=!1,t.render(),!0):r(`#btn-toggle-shop-guide`)?(i(),t.showShopGuide=!t.showShopGuide,t.render(),!0):r(`#btn-dismiss-shop-guide`)?(i(),t.showShopGuide=!1,t.render(),!0):!1}function ye(e){let{host:t,st:n,pick:r,click:i,goHome:a}=e,o=r(`[data-phone-theme]`);if(o){let e=o.dataset.phoneTheme;if(e===t.phoneTheme)return!0;i(),t.phoneTheme=e;try{localStorage.setItem(`juragan_kos_phone_theme_v1`,e)}catch{}return t.render(),!0}let s=r(`[data-app]`);if(s){if(i(),s.dataset.app===`rooms`)return t.cb.onOpenRooms?.(),!0;let e=s.dataset.app;return t.activeTab=e,t.activeWaMsgId=null,e===`wa`&&t.cb.onMarkWaRead(),t.render(),!0}return!1}function be(e){let{host:t,st:n,pick:r,click:i,goHome:a}=e,o=r(`[data-wa-action]`);if(o){let e=Number(o.dataset.waRoom??0);switch(o.dataset.waAction){case`repair`:t.cb.onResolvePaidComplaint(e);break;case`chase-rent`:t.cb.onSendRentReminder(e);break;case`quick-reply`:{i();let e=o.dataset.waMsgId??``,n=o.dataset.waReply??``;e&&n&&t.cb.onQuickReplyWa?.(e,n);break}case`claim`:t.cb.onClaimWishReward(e);break;case`shop`:{i();let n=o.dataset.waKind;t.shopRoomIdx=e,n===`paint`?t.shopCategory=`dekor_cat`:n===`ac`?t.shopCategory=`furnitur`:n===`wifi_pro`&&(t.shopCategory=`renovasi`,t.renovasiFilter=`fasilitas`),t.activeTab=`shop`,t.render(),requestAnimationFrame(()=>{let e=t.screenEl.querySelector(`.shop-requested`);e&&e.scrollIntoView({behavior:`smooth`,block:`center`})});break}}return!0}if(r(`#wa-back`))return i(),t.activeWaMsgId=null,t.render(),!0;if(r(`#wa-btn-notify-pkg`))return i(),t.cb.onNotifyDoorPackage?.(),!0;let s=r(`[data-mid]`);return s?(i(),t.activeWaMsgId=s.dataset.mid||null,t.render(),!0):!1}function xe(e){let{host:t,st:n,pick:r,click:i,goHome:a}=e,o=r(`[data-cal-date]`);if(o)return i(),t.selectedCalDate=Number(o.dataset.calDate),t.render(),!0;let s=r(`[data-cal-remind]`);return s?(i(),t.cb.onSendRentReminder(Number(s.dataset.calRemind)),!0):!1}function Se(e){let{host:t,st:n,pick:r,click:i,goHome:a}=e,o=r(`[data-remind]`);return o?(t.cb.onSendRentReminder(Number(o.dataset.remind)),!0):!1}function Ce(e){let{host:t,st:n,pick:r,click:i,goHome:a}=e,o=r(`[data-rival-tab]`);if(o)return i(),t.rivalTab=o.dataset.rivalTab,t.render(),!0;let s=r(`[data-ach-tab]`);if(s)return i(),t.rivalAchTab=s.dataset.achTab,t.render(),!0;let c=r(`[data-claim-ach]`);return c?(i(),t.cb.onClaimAchievement(c.dataset.claimAch),!0):r(`#phone-buy-melati`)?(i(),t.cb.onBuyKosMelati(),t.render(),!0):r(`#phone-claim-weekly`)?(i(),t.cb.onClaimWeeklyChallenge?.(),t.render(),!0):r(`#phone-pay-thr`)?(i(),t.cb.onPayLebaranThr?.(),t.render(),!0):!1}function we(e){let{host:t,st:n,pick:r,click:i,goHome:a}=e,o=r(`[data-bank-tab]`);if(o)return i(),t.bankTab=o.dataset.bankTab,t.render(),!0;if(r(`[data-open-bank-loan]`))return i(),t.activeTab=`bank`,t.bankTab=`pinjaman`,t.render(),!0;if(r(`#phone-toggle-promo`))return i(),t.cb.onTogglePromo(),!0;if(r(`#phone-buy-supplies`))return i(),t.cb.onBuySupplies(n.sideBusiness===`laundry`?`laundry`:`warung`),!0;if(r(`#phone-loan-kur`))return i(),t.cb.onTakeLoan(`kur`),!0;if(r(`#phone-loan-bank`))return i(),t.cb.onTakeLoan(`bank`),!0;if(r(`#phone-loan-shark`))return i(),t.cb.onTakeLoan(`rentenir`),!0;if(r(`#phone-toggle-loan-autodebit`))return i(),t.cb.onToggleLoanAutoDebit?.(),t.render(),!0;if(r(`#phone-repay-full`))return i(),t.showInstallmentForm=!1,t.cb.onRepayLoan(),!0;if(r(`#phone-toggle-installment`))return i(),t.showInstallmentForm=!t.showInstallmentForm,t.render(),!0;if(r(`#phone-repay-custom`)){i();let e=t.screenEl.querySelector(`#phone-installment-input`);return t.cb.onRepayLoan(e?Number(e.value):0),!0}let s=r(`.loan-quick-chip`);if(s){i();let e=t.screenEl.querySelector(`#phone-installment-input`);return e&&s.dataset.cicil&&(e.value=s.dataset.cicil),!0}return r(`#phone-emg-sell`)?(i(),t.cb.onEmergencySellFurniture(),!0):r(`#phone-emg-daily`)?(i(),t.cb.onEmergencyDailyRent(),!0):r(`#phone-emg-advance`)?(i(),t.cb.onEmergencyAdvanceRent(),!0):!1}function Te(e){let{host:t,st:n,pick:r,click:i,goHome:a}=e,o=r(`[data-shop-cat]`);if(o)return i(),t.shopCategory=o.dataset.shopCat,t.render(),!0;let s=r(`[data-renov-filter]`);if(s)return i(),t.renovasiFilter=s.dataset.renovFilter,t.render(),!0;let c=r(`[data-shop-room]`);if(c)return i(),t.shopRoomIdx=Number(c.dataset.shopRoom),t.render(),!0;let l=r(`[data-shop-paint]`);if(l)return t.cb.onBuyPaint(t.shopRoomIdx,l.dataset.shopPaint),!0;let u=r(`[data-shop-stock]`);if(u)return t.cb.onInstallStock(t.shopRoomIdx,u.dataset.shopStock),!0;let d=r(`[data-shop-buy]`);if(d)return t.cb.onBuyFurniture(t.shopRoomIdx,d.dataset.shopBuy),!0;let f=r(`[data-ext-paint]`);if(f)return t.cb.onBuyExteriorPaint(f.dataset.extPaint),!0;let p=r(`[data-shop-upg]`);if(p)return t.cb.onBuyUpgrade(p.dataset.shopUpg),!0;if(r(`#phone-shop-side-biz`))return i(),t.cb.onOpenSideBusiness(),!0;if(r(`#phone-adopt-cat`))return t.cb.onAdoptPetCat(),!0;if(r(`#phone-adopt-dog`))return t.cb.onAdoptPetDog(),!0;if(r(`#phone-hire-staff`))return t.cb.onHireStaff(),!0;if(r(`#phone-hire-laundry-staff`))return t.cb.onHireLaundryStaff(),!0;let m=r(`[data-staff-salary]`);if(m)return i(),t.cb.onNegotiateStaffSalary?.(m.dataset.staffSalary,Number(m.dataset.staffOffer??0)),t.render(),!0;if(r(`[data-pay-staff-arrears]`))return i(),t.cb.onPayStaffArrears?.(),t.render(),!0;let h=r(`[data-buy-plant]`);if(h)return t.cb.onBuyPlant(h.dataset.buyPlant),!0;let g=r(`[data-place-plant]`);if(g)return t.cb.onPlacePlant(g.dataset.placePlant),!0;if(r(`#phone-remove-nearest-plant`))return t.cb.onRemoveNearestPlant(),!0;let _=r(`[data-kos-theme]`);if(_)return t.cb.onBuyKosTheme?.(_.dataset.kosTheme),t.render(),!0;let v=r(`[data-yard-decor]`);return v&&(t.cb.onBuyYardDecor?.(v.dataset.yardDecor),t.render()),!1}var Ee=/dinda|siti|rina|ayu|putri|lestari|nadia|sari|tari|bella|mega|maya|citra|dewi|intan|wulan|nisa|tia|tiara|fitri|zahra|mbah|darmi|dina|luna|rani|siska|vivi|linda|sinta|ani|yuni|laila|farah|amel|cinta|nina|ibu|nenek/i;function Z(e,t=``,n,r){let i=[...e].reduce((e,t)=>e*31+t.charCodeAt(0)>>>0,7),a=Ee.test(e),o=/mbah|darmi|nenek|pak rt|hendra/i.test(e),s=/ucok|ojol|kurir/i.test(e+` `+t),c=/melati|saingan|rival/i.test(e+` `+t),l=[`#fde68a`,`#bae6fd`,`#fbcfe8`,`#bbf7d0`,`#ddd6fe`,`#fed7aa`,`#fecdd3`,`#a7f3d0`],u=s?`#bbf7d0`:c?`#fecdd3`:l[i%l.length],d=[`#f3c6a5`,`#e7b18c`,`#d89b72`,`#f7d2b6`],f=typeof r==`number`?`#`+(r&0xffffff).toString(16).padStart(6,`0`):d[i%d.length],p=[`#2563eb`,`#dc2626`,`#059669`,`#7c3aed`,`#d97706`,`#0d9488`,`#e11d48`,`#334155`],m=s?`#16a34a`:typeof n==`number`?`#`+(n&0xffffff).toString(16).padStart(6,`0`):p[(i>>2)%p.length],h=o?`#64748b`:[`#1e1b18`,`#3b2417`,`#27272a`,`#4a2c1a`][i%4],g=/skripsi|kantor|dosen|it|pak rt|hendra|mbah|darmi/i.test(e+` `+t)||i%5==0,_=a&&!o&&i%3==0,v=/pak rt|hendra/i.test(e),y=!a&&(o||/ucok|bapak|pak/i.test(e)),b=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="${u}"/>${_?`<ellipse cx="32" cy="36" rx="18" ry="20" fill="${m}"/>`:a?`<path d="M15 32 C14 14,50 14,49 32 L50 47 C45 50,19 50,14 47 Z" fill="${h}"/>`:`<path d="M17 28 C17 13,47 13,47 28 C44 21,20 21,17 28 Z" fill="${h}"/>`}<path d="M14 64 C16 49,48 49,50 64 Z" fill="${m}"/><rect x="28" y="42" width="8" height="8" rx="3" fill="${f}"/><circle cx="32" cy="30" r="13.5" fill="${f}"/>${_?`<path d="M16 28 C18 14,46 14,48 28 C44 20,20 20,16 28 Z" fill="${m}"/>`:a?`<path d="M17 26 C20 14,44 14,47 26 C42 20,28 19,17 26 Z" fill="${h}"/>`:v?`<rect x="19" y="10" width="26" height="11" rx="3" fill="#18181b"/>`:`<path d="M18 25 C21 14,43 14,46 25 C40 19,24 19,18 25 Z" fill="${h}"/>`}<circle cx="26.5" cy="30" r="1.8" fill="#1e293b"/><circle cx="37.5" cy="30" r="1.8" fill="#1e293b"/>${g?`<g stroke="#1e293b" stroke-width="1.5" fill="rgba(255,255,255,0.22)"><circle cx="26" cy="30" r="4.2"/><circle cx="38" cy="30" r="4.2"/><line x1="30.2" y1="30" x2="33.8" y2="30"/></g>`:``}${y?`<path d="M27 36 Q32 34 37 36" stroke="${h}" stroke-width="2.2" stroke-linecap="round" fill="none"/>`:``}${c?`<path d="M28 39 Q32 37 36 39" stroke="#9f1239" stroke-width="1.6" stroke-linecap="round" fill="none"/>`:`<path d="M28 38 Q32 41.5 36 38" stroke="#9a3412" stroke-width="1.6" stroke-linecap="round" fill="none"/>`}</svg>`;return`data:image/svg+xml;utf8,${encodeURIComponent(b)}`}function De(e,t){let n=Oe(e),r=Q(e,n),i=Ae(e,r,t);if(i)return i;let a=je(e,r),o=Me(e),s=n.filter(e=>!e.read).length,c=t.showWaGuide?`
        <div class="phone-guide-card" style="margin:8px 10px 4px;">
          <h4>Panduan WhatsApp Juragan</h4>
          <ul class="phone-guide-list">
            <li><b>1 Ruang per Penghuni:</b> Semua chat dari anak kos yang sama otomatis tergabung rapi.</li>
            <li><b>Keluhan &amp; Tagihan:</b> Ketuk chat bertanda <b>!</b> lalu tekan tombol tindakan di bawah ruang chat.</li>
            <li><b>Info Paket COD:</b> Saat kamu taruh paket di depan pintu kamar terkunci, tombol <b>Kabari via WA (+Tip)</b> muncul di sini.</li>
          </ul>
          <button type="button" class="phone-btn-primary" id="btn-dismiss-wa-guide" style="margin-top:6px;">Tutup ✓</button>
        </div>
      `:``;return{scrollThreadToBottom:!1,html:`
      <div class="phone-app-header wa-header">
        <button id="phone-go-home" class="phone-back-btn">←</button>
        <div style="flex:1;min-width:0;">
          <div class="wa-chat-name">WhatsApp Juragan</div>
          <div class="wa-chat-sub">${s>0?`${s} pesan belum dibaca`:`${r.length} ruang chat aktif`}</div>
        </div>
        <button id="btn-toggle-wa-guide" class="shop-help-btn ${t.showWaGuide?`active`:``}" type="button" title="Panduan WhatsApp">?</button>
      </div>
      ${c}
      ${o}
      <div class="wa-list">${a}</div>
    `}}function Oe(e){let t=[...e.whatsappMessages||[]];return e.rooms.forEach((n,r)=>{let i=n.tenant?.complaint;i&&!i.resolved&&n.tenant&&(t.some(e=>e.roomIndex===r&&e.complaintId===i.id)||t.push({id:`wa_sync_${i.id}_${r}`,roomIndex:r,roomId:n.id,senderName:n.tenant.name,senderRole:n.tenant.archetypeLabel,avatarUrl:``,day:e.day,timeLabel:`Baru`,text:i.message,read:!1,complaintId:i.id}))}),t}function Q(e,t){let n=e=>`${e.senderName}::${e.roomId}`,r=new Map;for(let e of t){let t=n(e),i=r.get(t);i?(i.push(e),r.delete(t),r.set(t,i)):r.set(t,[e])}return[...r.entries()].map(([e,t])=>({key:e,items:t,latest:t[t.length-1]})).reverse().sort((t,n)=>{let r=e.rooms[t.latest.roomIndex],i=e.rooms[n.latest.roomIndex],a=r?.tenant?.complaint&&!r.tenant.complaint.resolved&&t.items.some(e=>e.complaintId===r.tenant?.complaint?.id)?1:0;return(i?.tenant?.complaint&&!i.tenant.complaint.resolved&&n.items.some(e=>e.complaintId===i.tenant?.complaint?.id)?1:0)-a})}function ke(e){let t=(e.text||``).toLowerCase();return e.complaintId||/bocor|rusak|mati|berisik|kotor|panas|bau|perbaik|tolong|keluh|mampet|rembes/.test(t)?[`Siap, segera saya cek & bereskan ya 👍`,`Maaf bikin nggak nyaman, langsung saya tangani 🙏`,`Oke, makasih sudah kasih info!`]:/sewa|transfer|bayar|lunas|nunggak|tagih|dp|deposit|gaji/.test(t)?[`Oke sip, makasih banyak ya 👍`,`Diterima, makasih sudah tepat waktu 😊`,`Baik, kabari aja kalau ada kendala ya`]:/makasih|terima kasih|nyaman|betah|keren|senang|paket|kresek|makanan/.test(t)?[`Sama-sama! Kabari kalau butuh apa-apa ya 😊`,`Syukurlah, semoga makin betah di kos 🙏`,`Siap, sama-sama 👍`]:[`Siap, makasih infonya ya 👍`,`Oke, sudah saya catat 🙏`,`Baik, kabari lagi kalau ada apa-apa 😊`]}function Ae(e,t,n){let r=n.activeWaMsgId?t.find(e=>e.key===n.activeWaMsgId)??null:null;if(r){let t=r.latest,n=e.rooms[t.roomIndex],a=n?.tenant?.complaint,o=r.items.some(e=>!!e.complaintId),s=!!(a&&!a.resolved&&r.items.some(e=>e.complaintId===a.id)),c=``;if(s&&a&&n){if(a.repairCost&&a.repairCost>0){let n=e.money>=a.repairCost;c=`
            <div class="wa-action-card">
              <div class="wa-action-title">Tindakan Perbaikan Darurat</div>
              <div class="wa-action-sub">Biaya tukang &amp; suku cadang: <b>−${i(a.repairCost)}</b></div>
              <button data-wa-action="repair" data-wa-room="${t.roomIndex}" class="btn-danger" ${n?``:`disabled`}>
                Panggil Tukang &amp; Perbaiki (−${i(a.repairCost)})
              </button>
            </div>
          `}else c=a.kind===`ac`&&n.furniture.ac||a.kind===`paint`&&n.wallPaint===a.targetPaint||a.kind===`wifi_pro`&&e.upgrades.wifi_pro?`
              <div class="wa-action-card">
                <div class="wa-action-title">Permintaan Sudah Terpenuhi!</div>
                <button data-wa-action="claim" data-wa-room="${t.roomIndex}" class="btn-success">
                  Konfirmasi Selesai (+0,25★ Rating &amp; Sewa Naik)
                </button>
              </div>
            `:`
              <div class="wa-action-card">
                <div class="wa-action-title">Permintaan Upgrade Kamar ${n.id}</div>
                <div class="wa-action-sub">Buka Toko untuk pasang barang/cat yang diminta (+0,25★ Rating &amp; sewa kamar naik)</div>
                <button data-wa-action="shop" data-wa-room="${t.roomIndex}" data-wa-kind="${a.kind}" class="btn-primary">Buka Toko [B]</button>
              </div>
            `}else o&&(c=`<div class="wa-resolved-pill">✓ Keluhan sebelumnya sudah ditangani!</div>`);if(n?.tenant&&(n.tenant.rentStatus===`late`||n.tenant.rentStatus===`due`)){let e=n.tenant.rentStatus===`late`,r=u.rentAndArrears.fleeAfterLateDays,i=Math.min(Math.max(1,n.tenant.missedPayments??1),r);c+=`
          <div class="wa-action-card">
            <div class="wa-action-title">${e?`Sewa Menunggak ${i}/${r} hari!`:`Sewa Jatuh Tempo`}</div>
            <div class="wa-action-sub">${e?typeof n.tenant.politePayDay==`number`?`Sudah janji bayar Hari ${n.tenant.politePayDay}. Kalau tidak ditepati, ${j(n.tenant.name)} langsung dipersilakan keluar (batas nunggak ${r} hari).`:`Kalau nunggak sampai hari ke-${r}, ${j(n.tenant.name)} dipersilakan keluar — deposit jadi pengaman. Tagih sekarang via WA.`:`Kirim penagihan lewat WA agar ${j(n.tenant.name)} langsung transfer ke m-Banking.`}</div>
            <button data-wa-action="chase-rent" data-wa-room="${t.roomIndex}" class="phone-btn-primary">${e?`Tagih Ulang Tunggakan via WA`:`Tagih Sewa via WA (Transfer Bank)`}</button>
          </div>
        `}let l=r.items.map(e=>e.isReminder||e.id.startsWith(`wa_pkg_`)?`
              ${e.replyText?`<div class="wa-bubble outgoing"><div class="wa-bubble-text">${j(e.replyText)}</div><div class="wa-bubble-time">Juragan ✓✓</div></div>`:``}
              ${e.text?`<div class="wa-bubble incoming"><div class="wa-bubble-text">${j(e.text)}</div><div class="wa-bubble-time">Hari ${e.day} · ${j(e.timeLabel)}</div></div>`:``}
            `:`
              <div class="wa-bubble incoming">
                <div class="wa-bubble-text">${j(e.text)}</div>
                <div class="wa-bubble-time">Hari ${e.day} · ${j(e.timeLabel)}</div>
              </div>
              ${e.replyText?`<div class="wa-bubble outgoing"><div class="wa-bubble-text">${j(e.replyText)}</div><div class="wa-bubble-time">Juragan ✓✓</div></div>`:``}
            `).join(``),d=Z(t.senderName,t.senderRole,n?.tenant?.shirtColor,n?.tenant?.skinColor),f=t.text&&!t.replyText?`
          <div class="wa-quick-reply-bar">
            <div class="wa-quick-reply-label">Balas ${j(t.senderName)}:</div>
            <div class="wa-quick-reply-chips">
              ${ke(t).map(e=>`<button type="button" class="wa-quick-reply-chip" data-wa-action="quick-reply" data-wa-room="${t.roomIndex}" data-wa-msg-id="${j(t.id)}" data-wa-reply="${j(e)}">${j(e)}</button>`).join(``)}
            </div>
          </div>
        `:``;return{scrollThreadToBottom:!0,html:`
        <div class="phone-app-header wa-header">
          <button id="wa-back" class="phone-back-btn">←</button>
          <img class="wa-avatar-sm" src="${d}" alt="${j(t.senderName)}" />
          <div>
            <div class="wa-chat-name">${j(t.senderName)}</div>
            <div class="wa-chat-sub">${t.roomId>0?`Kamar ${t.roomId} · `:``}${j(t.senderRole)}</div>
          </div>
        </div>
        <div class="wa-thread" id="wa-thread-scroll">
          ${l}
          ${c}
        </div>
        ${f}
      `}}return null}function je(e,t){return t.length===0?`<div class="phone-empty">Belum ada pesan WhatsApp dari anak kos.</div>`:t.map(({key:t,items:n,latest:r})=>{let i=e.rooms[r.roomIndex],a=!!(i?.tenant?.complaint&&!i.tenant.complaint.resolved&&n.some(e=>e.complaintId===i.tenant?.complaint?.id)),o=r.roomId>0?`${r.senderName} (Kmr ${r.roomId})`:r.senderName,s=Z(r.senderName,r.senderRole,i?.tenant?.shirtColor,i?.tenant?.skinColor);return`
                <button class="wa-list-item" data-mid="${t.replace(/"/g,`&quot;`)}">
                  <img class="wa-avatar" src="${s}" alt="${r.senderName}" />
                  <div class="wa-list-body">
                    <div class="wa-list-top">
                      <span class="wa-list-name">${o}</span>
                      <span class="wa-list-time">H-${r.day}</span>
                    </div>
                    <div class="wa-list-preview">${r.text||r.replyText||``}</div>
                  </div>
                  ${a?`<span class="wa-open-dot" title="Perlu ditangani">!</span>`:``}
                </button>
              `}).join(``)}function Me(e){let t=e.ojolOrder?.active&&e.ojolOrder.placedAtDoor&&!e.ojolOrder.notifiedViaWa?{kind:`ojol`,roomIndex:e.ojolOrder.roomIndex,tenantName:e.ojolOrder.tenantName,itemLabel:e.ojolOrder.itemLabel,rewardText:`Tip`}:e.buDewiOrder&&e.buDewiOrder.pickedUp&&e.buDewiOrder.placedAtDoor&&!e.buDewiOrder.notifiedViaWa?{kind:`kresek`,roomIndex:e.buDewiOrder.roomIndex,tenantName:e.buDewiOrder.tenantName,itemLabel:e.buDewiOrder.itemLabel,rewardText:`${i(e.buDewiOrder.cost+e.buDewiOrder.tip)}`}:null,n=t?e.rooms[t.roomIndex]:null;return t?`
        <div class="wa-action-card" style="margin:8px 10px 4px;background:#ecfdf5;border:1px solid #86efac;">
          <div class="wa-action-title" style="color:#166534;">${t.kind===`kresek`?`🛍️ Kresek Makanan`:`📦 Paket`} di Depan Pintu Kamar ${n?.id??``}</div>
          <div class="wa-action-sub" style="color:#15803d;"><b>${t.itemLabel}</b> untuk <b>${t.tenantName}</b> sudah kamu taruh di depan pintu.</div>
          <button id="wa-btn-notify-pkg" class="btn-success" style="margin-top:6px;">
            📱 Kabari ${t.tenantName} via WA (${t.kind===`kresek`?`Ganti + Tip ${t.rewardText}`:`Dapat Tip`})
          </button>
        </div>
      `:``}function $(e,t){let n=F(t,e),r=I(t,e),a=r>=65?`#15803d`:r>=40?`#b45309`:`#b91c1c`,o=r>=85?`Sangat senang`:r>=65?`Senang`:r>=40?`Biasa`:`Kurang senang`,s=ee(e,n),c=B(t,e,t.day),l=t.risk?.unpaidStaffSalary??0,u=l>0&&t.money>=l,d=l>0?`<div style="margin-top:6px;padding:6px 8px;border-radius:8px;background:#fef2f2;border:1px solid #fca5a5;color:#991b1b;font-size:11px;display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
          <span>⚠️ Tunggakan gaji: <b>${i(l)}</b></span>
          <button data-pay-staff-arrears="1" class="phone-shop-btn ${u?`buy`:`locked`}" style="padding:4px 8px;font-size:10.5px;" ${u?``:`disabled`}>Lunasi</button>
        </div>`:``;return`
    <div class="cal-detail-desc" style="margin-top:4px;">
      Gaji: <b>${i(n)}</b>/10 hari · Moral: <b style="color:${a};">${r}% (${o})</b>
      ${c.allowed?``:`<br/><span style="color:#b45309;font-size:10.5px;">Negosiasi berikutnya dalam ${c.daysLeft} hari</span>`}
    </div>
    ${d}
    <div class="phone-staff-offers">
      ${s.map(t=>{let r=t-n,a=r===0?`Tetap`:`${r>0?`+`:`−`}${i(Math.abs(r))}`;return`<button data-staff-salary="${e}" data-staff-offer="${t}" class="phone-shop-btn ${c.allowed?r>0?`buy`:r===0?`done`:`locked`:`locked`}" style="font-size:11px;padding:7px 6px;" ${c.allowed?``:`disabled`}>
            ${a}
          </button>`}).join(``)}
    </div>
  `}function Ne(e,t){let n=t.shopRoomIdx,r=e.rooms[n],a=t=>e.inventory[t]??0,o=r.tenant?.complaint,c=o&&!o.resolved&&o.kind===`paint`&&r.wallPaint!==o.targetPaint?o.targetPaint:null,l=!(!o||o.resolved||o.kind!==`ac`||r.furniture.ac),u=e.upgrades.wifi_pro?void 0:e.rooms.find(e=>e.tenant?.complaint&&!e.tenant.complaint.resolved&&e.tenant.complaint.kind===`wifi_pro`),d=e.rooms.map((e,t)=>{let r=e.tenant?.complaint,i=!!(r&&!r.resolved&&(r.kind===`paint`&&e.wallPaint!==r.targetPaint||r.kind===`ac`&&!e.furniture.ac));return`
          <button class="phone-room-pill ${t===n?`active`:``}${i?` has-req`:``}" data-shop-room="${t}">
            <span class="room-pill-dot ${e.tenant?`occ`:`empty`}"></span>K.${e.id}${i?` ★`:``}
          </button>
        `}).join(``),f=[{id:`furnitur`,label:`Furnitur`},{id:`kamar_mandi`,label:`K. Mandi`},{id:`dekor_cat`,label:`Dekor & Cat`},{id:`renovasi`,label:`Renovasi`},{id:`peliharaan`,label:`Peliharaan`},{id:`staf`,label:`Staf`}].map(e=>`
          <button class="phone-shop-tab ${t.shopCategory===e.id?`active`:``}" data-shop-cat="${e.id}">
            ${e.label}
          </button>
        `).join(``),p=[`kloset`,`shower`,`wastafel`],m=[`karpet`,`tanaman`,`poster`],h=[`kasur`,`kasur_mewah`,`kipas`,`meja`,`meja_bagus`,`lemari`,`ac`],g={kasur:`🛏️`,kasur_mewah:`🛌`,kipas:`🌀`,meja:`🪑`,meja_bagus:`💻`,lemari:`🚪`,ac:`❄️`,kloset:`🚽`,shower:`🚿`,wastafel:`🚰`,karpet:`🧶`,tanaman:`🪴`,poster:`🖼️`},_=t=>`
        <div class="phone-shop-list">
          ${s.filter(e=>t.includes(e.id)).map(t=>{let n=!!r.furniture[t.id],o=a(t.id),s=!n&&e.money>=t.price,c=``;c=n?`<button class="phone-shop-btn done shop-row-cta" disabled>✓ Terpasang</button>`:o>0?`<button class="phone-shop-btn stock shop-row-cta" data-shop-stock="${t.id}">Pasang (${o})</button>`:`<button class="phone-shop-btn ${s?`buy`:`locked`} shop-row-cta" data-shop-buy="${t.id}" ${s?``:`disabled`}>${i(t.price)}</button>`;let u=t.id===`ac`&&l;return`
                <div class="phone-shop-row ${n?`installed`:``}${u?` shop-requested`:``}">
                  <span class="phone-shop-card-ico" aria-hidden="true">${g[t.id]||`📦`}</span>
                  <div class="phone-shop-row-info">
                    <div class="phone-shop-card-name">${t.name}${u?` <span class="shop-req-badge">Diminta K.${r.id}</span>`:``}</div>
                    <span class="phone-shop-card-meta">+${i(t.rentBonus*4)}/10 hari</span>
                  </div>
                  ${c}
                </div>
              `}).join(``)}
        </div>
      `,v={st:e,view:t,activeRoom:r,requestedPaint:c,requestedAc:l,requestedWifiRoom:u,renderCatalogCards:_,decorIds:m},y=``;t.shopCategory===`furnitur`?y=_(h):t.shopCategory===`kamar_mandi`?y=_(p):t.shopCategory===`dekor_cat`?y=Pe(v):t.shopCategory===`renovasi`?y=Fe(v):t.shopCategory===`peliharaan`?y=Ie(v):t.shopCategory===`staf`&&(y=Le(v));let b=t.showShopGuide?`
        <div class="phone-guide-card shop-guide-card">
          <h4>Panduan Toko Online</h4>
          <ul class="phone-guide-list">
            <li><b>1. Pilih Kamar:</b> Ketuk <b>K.101 / K.102 / K.103</b> di atas (kamar kosong butuh Kasur dulu biar bisa dihuni).</li>
            <li><b>2. Beli &amp; Langsung Pasang:</b> Ketuk tombol harga — barang otomatis terpasang di kamar terpilih!</li>
            <li><b>3. Tab Renovasi, Peliharaan, &amp; Staf:</b> Upgrade bangunan &amp; tema di Renovasi, adopsi hewan di Peliharaan, dan rekrut/atur gaji staf di tab Staf.</li>
          </ul>
          <button type="button" class="phone-guide-btn" id="btn-dismiss-shop-guide">Tutup Panduan</button>
        </div>
      `:``;return`
      <div class="phone-app-header shop-header">
        <button id="phone-go-home" class="phone-back-btn">←</button>
        <div style="flex:1; min-width:0;">
          <div class="wa-chat-name">Toko Online</div>
        </div>
        <div class="shop-bal-pill">${i(e.money)}</div>
        <button id="btn-toggle-shop-guide" class="phone-back-btn shop-help-btn" title="Panduan Toko">?</button>
      </div>
      <div class="phone-shop-tabs">${f}</div>
      ${t.shopCategory!==`renovasi`&&t.shopCategory!==`peliharaan`&&t.shopCategory!==`staf`?`
            <div class="phone-room-bar">
              <span class="phone-room-bar-lbl">Kamar:</span>
              <div class="phone-room-pills">${d}</div>
            </div>
          `:``}
      <div class="phone-scroll-body phone-shop-body">
        ${b}
        ${y}
      </div>
    `}function Pe(e){let{st:t,view:n,activeRoom:r,requestedPaint:a,requestedAc:o,requestedWifiRoom:s,renderCatalogCards:c,decorIds:l}=e,u=f.map(e=>{let n=r.wallPaint===e.id,o=e.id===a,s=!n&&t.money>=e.price;return`
          <button class="phone-paint-chip ${n?`active`:``}${o?` shop-requested`:``}" data-shop-paint="${e.id}" ${n||!s?`disabled`:``}>
            <span class="phone-paint-dot" style="background:${e.cssHex};"></span>
            <span class="phone-paint-info">
              <b>${e.name}</b>
              <small>${n?`Aktif`:e.price===0?`Gratis`:i(e.price)}</small>
              ${o?`<span class="shop-req-badge">Diminta K.${r.id}</span>`:``}
            </span>
          </button>
        `}).join(``);return`
        <div class="phone-sub-heading" style="margin-top:2px;">Cat Dinding K.${r.id}</div>
        <div class="phone-paint-grid">${u}</div>
        <div class="phone-sub-heading" style="margin-top:10px;">Dekorasi K.${r.id}</div>
        ${c(l)}
      `}function Fe(r){let{st:o,view:s,activeRoom:c,requestedPaint:u,requestedAc:d,requestedWifiRoom:f,renderCatalogCards:p,decorIds:m}=r,h=e.find(e=>e.id===o.sideBusiness),_=o.upgrades.lahan_baru?`
          <div class="phone-shop-biz">
            <div>
              <div class="phone-shop-card-name">Usaha Blok B</div>
              <div class="phone-shop-card-meta">${h?h.name:`Warung / Laundry`}</div>
            </div>
            <button id="phone-shop-side-biz" class="phone-shop-btn stock">${h?`Kelola`:`Buka`}</button>
          </div>
        `:``,v=e=>e===`fasad_mewah`||e===`taman_mewah`||e===`kolam_mewah`?`fasad`:e===`lantai_2`||e===`lahan_baru`||e===`blok_b_lantai_2`?`ekspansi`:`fasilitas`,y=e=>e===`fasad`?`Fasad & Taman`:e===`ekspansi`?`Ekspansi`:`Fasilitas`,b=s.renovasiFilter,x=`
        <div class="phone-renov-filters">
          <button class="phone-renov-chip ${b===`all`?`active`:``}" data-renov-filter="all">Semua</button>
          <button class="phone-renov-chip ${b===`fasad`?`active`:``}" data-renov-filter="fasad">Fasad &amp; Taman</button>
          <button class="phone-renov-chip ${b===`ekspansi`?`active`:``}" data-renov-filter="ekspansi">Ekspansi</button>
          <button class="phone-renov-chip ${b===`fasilitas`?`active`:``}" data-renov-filter="fasilitas">Fasilitas</button>
        </div>
      `,S=o.rooms.filter(e=>e.block===`A`),C=!!o.upgrades.lantai_2&&S.length>=6&&S.every(e=>e.tenant!==null),w=n.filter(e=>b===`all`||v(e.id)===b).map(e=>{let t=o.upgrades[e.id],n=e.id===`lahan_baru`&&!t,r=e.id===`kolam_mewah`&&!o.upgrades.lahan_baru,a=e.id===`blok_b_lantai_2`&&(!o.upgrades.lahan_baru||!o.upgrades.lantai_2),s=r||a||n,c=!t&&!s&&o.money>=e.price,l=v(e.id),u=t?`Dimiliki`:n?C?`Beli di Papan Lahan Sebelah`:`Butuh Blok A Lt.2 & Penuh`:r?`Buka Zona 2 Dulu`:a?`Butuh Lt.2 & Blok B`:i(e.price),d=e.id===`wifi_pro`&&!!f,p=e.id===`lantai_2`&&!t&&!s&&!c;return`
          <div class="phone-shop-card ${t?`installed`:``}${d?` shop-requested`:``}">
            <span class="phone-renov-tag tag-${l}">${y(l)}</span>
            <div class="phone-shop-card-name">${e.name}${d&&f?` <span class="shop-req-badge">Diminta K.${f.id}</span>`:``}</div>
            <div class="phone-shop-card-meta">+${e.ratingBonus.toFixed(2)} Rating</div>
            <button class="phone-shop-btn ${t?`done`:c?`buy`:`locked`}" data-shop-upg="${e.id}" ${c?``:`disabled`}>
              ${u}
            </button>
            ${p?`<button type="button" class="phone-shop-btn" data-open-bank-loan="1" style="margin-top:4px;background:#eff6ff;color:#1d4ed8;border:1px solid #93c5fd;font-size:10.5px;">🏦 Uang kurang? Pinjam di Bank</button>`:``}
          </div>
        `}).join(``),T=o.plantStock?.bonsai??0,E=o.plantStock?.maple??0,D=o.customPlants?.length??0,O=b===`all`||b===`fasad`,k=O?`
        <div class="phone-shop-card">
          <span class="phone-renov-tag tag-fasad">Tanaman Hias</span>
          <div class="phone-shop-card-name">Pohon Bonsai (${T} stok)</div>
          <div class="phone-shop-card-meta">Taruh bebas di halaman</div>
          <div style="display:flex;gap:5px;margin-top:4px;">
            <button data-buy-plant="bonsai" class="phone-shop-btn ${o.money>=75e3?`buy`:`locked`}" style="flex:1;" ${o.money>=75e3?``:`disabled`}>Beli ${i(75e3)}</button>
            <button data-place-plant="bonsai" class="phone-shop-btn ${T>0?`install`:`locked`}" style="flex:1;" ${T>0?``:`disabled`}>Taruh Sini</button>
          </div>
        </div>
        <div class="phone-shop-card">
          <span class="phone-renov-tag tag-fasad">Tanaman Hias</span>
          <div class="phone-shop-card-name">Japanese Maple (${E} stok)</div>
          <div class="phone-shop-card-meta">Terpasang: ${D} pohon</div>
          <div style="display:flex;gap:5px;margin-top:4px;">
            <button data-buy-plant="maple" class="phone-shop-btn ${o.money>=18e4?`buy`:`locked`}" style="flex:1;" ${o.money>=18e4?``:`disabled`}>Beli ${i(18e4)}</button>
            <button data-place-plant="maple" class="phone-shop-btn ${E>0?`install`:`locked`}" style="flex:1;" ${E>0?``:`disabled`}>Taruh Sini</button>
          </div>
          ${D>0?`<button id="phone-remove-nearest-plant" class="phone-shop-btn" style="margin-top:5px;width:100%;background:#fee2e2;color:#b91c1c;">Cabut Terdekat</button>`:``}
        </div>
      `:``,A=o.testMode?10:l(o),j=o.unlockedThemes??[`klasik`],M=`${O?t.filter(e=>e.id!==`klasik`).map(e=>{let t=j.includes(e.id),n=(o.kosTheme??`klasik`)===e.id,r=A<e.unlockLevel,a=!r&&(t||o.testMode||o.money>=e.price);return`
                <div class="phone-shop-card ${n?`installed`:``}">
                  <span class="phone-renov-tag tag-fasad">Tema Fasad · Lv.${e.unlockLevel}</span>
                  <div class="phone-shop-card-name">${e.name}</div>
                  <div class="phone-shop-card-meta">${e.description}</div>
                  <button data-kos-theme="${e.id}" class="phone-shop-btn ${n?`done`:r?`locked`:a?`buy`:`locked`}" ${n||!a?`disabled`:``}>
                    ${n?`Aktif`:r?`Terkunci (Lv.${e.unlockLevel})`:t?`Pakai Tema`:i(e.price)}
                  </button>
                </div>
              `}).join(``)+a.map(e=>{let t=!!o.yardDecor?.[e.id],n=A<e.unlockLevel,r=!t&&!n&&(o.testMode||o.money>=e.price);return`
              <div class="phone-shop-card ${t?`installed`:``}">
                <span class="phone-renov-tag tag-fasad">Hiasan Halaman · Lv.${e.unlockLevel}</span>
                <div class="phone-shop-card-name">${e.name}</div>
                <div class="phone-shop-card-meta">${e.description}</div>
                <button data-yard-decor="${e.id}" class="phone-shop-btn ${t?`done`:n?`locked`:r?`buy`:`locked`}" ${t||!r?`disabled`:``}>
                  ${t?`Terpasang`:n?`Terkunci (Lv.${e.unlockLevel})`:i(e.price)}
                </button>
              </div>
            `}).join(``):``}${k}`,N=o.exteriorPaint||`default`;return`${_}${x}${b===`all`||b===`fasad`?`
          <div class="phone-sub-heading" style="margin:6px 0 6px;">Cat Luar Bangunan Kos</div>
          <div class="phone-paint-grid" style="margin-bottom:10px;">
            ${g.map(e=>{let t=N===e.id,n=t||o.money>=e.price;return`
                <button class="phone-paint-chip ${t?`active`:``}" data-ext-paint="${e.id}" ${n?``:`disabled`}>
                  <span class="phone-paint-dot" style="background:${e.swatch};"></span>
                  <span>${e.name}</span>
                  <small>${t?`Dipakai`:e.price===0?`Gratis`:i(e.price)}</small>
                </button>
              `}).join(``)}
          </div>
        `:``}<div class="phone-shop-grid">${w}${M}</div>`}function Ie(e){let{st:t,view:n,activeRoom:r,requestedPaint:a,requestedAc:o,requestedWifiRoom:s,renderCatalogCards:c,decorIds:l}=e,u=!!t.hasPetCat,d=!u&&t.money>=15e4,f=!!t.hasPetDog,p=!f&&t.money>=15e4;return`
        <div class="phone-shop-grid">
          <div class="phone-shop-card ${u?`installed`:``}">
            <span class="phone-renov-tag tag-pet">Peliharaan</span>
            <div class="phone-shop-card-name">${u&&t.petCatName?`Kucing (${j(t.petCatName)})`:`Kucing Peliharaan`}</div>
            <div class="phone-shop-card-meta">Elus +Rating &amp; Energi</div>
            <button id="phone-adopt-cat" class="phone-shop-btn ${u?`done`:d?`buy`:`locked`}" ${d?``:`disabled`}>
              ${u?`Diadopsi`:i(15e4)}
            </button>
          </div>
          <div class="phone-shop-card ${f?`installed`:``}">
            <span class="phone-renov-tag tag-pet">Peliharaan</span>
            <div class="phone-shop-card-name">${f&&t.petDogName?`Anjing Pug (${j(t.petDogName)})`:`Anjing Pug`}</div>
            <div class="phone-shop-card-meta">Elus +Rating &amp; Energi</div>
            <button id="phone-adopt-dog" class="phone-shop-btn ${f?`done`:p?`buy`:`locked`}" ${p?``:`disabled`}>
              ${f?`Diadopsi`:i(15e4)}
            </button>
          </div>
        </div>
      `}function Le(e){let{st:t,view:n,activeRoom:r,requestedPaint:a,requestedAc:o,requestedWifiRoom:s,renderCatalogCards:c,decorIds:l}=e,u=!!t.staffHired,d=!u&&t.money>=25e5,f=!!t.laundryStaffHired,p=t.sideBusiness===`laundry`,m=!f&&p&&t.money>=15e5;return`
        <div class="phone-shop-staff-grid">
          <div class="phone-shop-card ${u?`installed`:``}">
            <span class="phone-renov-tag tag-staf">Staf Kos</span>
            <div class="phone-shop-card-name">Kang Ujang (Staf Kos)</div>
            <div class="phone-shop-card-meta">Auto sapu halaman &amp; jaga kos</div>
            ${u?$(`ujang`,t):`<button id="phone-hire-staff" class="phone-shop-btn ${d?`buy`:`locked`}" ${d?``:`disabled`}>
              ${i(25e5)}
            </button>`}
          </div>
          <div class="phone-shop-card ${f?`installed`:``}">
            <span class="phone-renov-tag tag-staf">Staf Laundry</span>
            <div class="phone-shop-card-name">Mbak Rini (Staf Laundry)</div>
            <div class="phone-shop-card-meta">Auto terima &amp; cuci laundry</div>
            ${f?$(`rini`,t):`<button id="phone-hire-laundry-staff" class="phone-shop-btn ${m?`buy`:`locked`}" ${m?``:`disabled`}>
              ${p?i(15e5):`Buka Laundry dulu`}
            </button>`}
          </div>
        </div>
      `}var Re=class{abort=new AbortController;overlay;deviceEl=null;screenEl;activeTab=`home`;activeWaMsgId=null;selectedCalDate=null;shopCategory=`furnitur`;bankTab=`ringkasan`;rivalTab=`rival`;renovasiFilter=`all`;shopRoomIdx=0;showPhoneGuide=!1;showShopGuide=!1;showWaGuide=!1;showInstallmentForm=!1;phoneTheme=`daylight`;state=null;cb;constructor(e){this.cb=e,this.overlay=document.getElementById(`phone-overlay`),this.screenEl=document.getElementById(`phone-screen-body`),this.deviceEl=document.getElementById(`phone-device`);try{let e=localStorage.getItem(`juragan_kos_phone_theme_v1`);(e===`glass`||e===`daylight`||e===`superapp`)&&(this.phoneTheme=e)}catch{}document.getElementById(`phone-close-btn`)?.addEventListener(`click`,()=>{A.playClick(),this.close()},{signal:this.abort.signal}),document.getElementById(`phone-home-bar`)?.addEventListener(`click`,()=>{A.playClick(),this.activeTab=`home`,this.activeWaMsgId=null,this.render()},{signal:this.abort.signal}),this.overlay.addEventListener(`click`,e=>{e.target===this.overlay&&(A.playClick(),this.close())},{signal:this.abort.signal}),this.screenEl.addEventListener(`click`,e=>this.handleScreenClick(e),{signal:this.abort.signal})}dispose(){this.abort.abort()}get visible(){return!this.overlay.classList.contains(`hidden`)}open(e,t=`home`){this.state=e,this.activeTab=t,this.activeWaMsgId=null,this.overlay.classList.remove(`hidden`),t===`wa`&&this.cb.onMarkWaRead(),this.render()}refresh(e){this.state=e,this.visible&&this.render()}close(){this.overlay.classList.add(`hidden`),this.cb.onClose()}lastRenderedTab=null;render(){let e=this.state;if(!e)return;let t=this.lastRenderedTab===this.activeTab,n=t?this.screenEl.scrollTop:0,i=t?this.screenEl.querySelector(`.phone-scroll-body`)?.scrollTop??0:0,a=t?document.getElementById(`phone-installment-input`):null,o=a?a.value:null,s=!!(a&&document.activeElement===a),c=s?a.selectionStart:null,l=s?a.selectionEnd:null,u=document.getElementById(`phone-status-time`);u&&(u.textContent=r(e.timeOfDay));let d=document.getElementById(`phone-status-weather`);if(d&&(d.textContent=e.weather===`rain`?`Hujan`:e.weather===`snow`?`Salju`:`Cerah`),this.deviceEl&&(this.deviceEl.dataset.phoneTheme=this.phoneTheme),this.activeTab===`home`)this.screenEl.innerHTML=le(e,{phoneTheme:this.phoneTheme,showPhoneGuide:this.showPhoneGuide});else if(this.activeTab===`wa`){let t=De(e,{activeWaMsgId:this.activeWaMsgId,showWaGuide:this.showWaGuide});if(this.screenEl.innerHTML=t.html,t.scrollThreadToBottom){let e=document.getElementById(`wa-thread-scroll`);e&&(e.scrollTop=e.scrollHeight)}}else if(this.activeTab===`calendar`){let t=ce(e,this.selectedCalDate);this.selectedCalDate=t.selectedCalDate,this.screenEl.innerHTML=t.html}else this.activeTab===`billing`?this.screenEl.innerHTML=M(e):this.activeTab===`bank`?this.screenEl.innerHTML=se(e,{bankTab:this.bankTab,showInstallmentForm:this.showInstallmentForm}):this.activeTab===`shop`?(this.shopRoomIdx>=e.rooms.length&&(this.shopRoomIdx=0),this.screenEl.innerHTML=Ne(e,{shopCategory:this.shopCategory,shopRoomIdx:this.shopRoomIdx,renovasiFilter:this.renovasiFilter,showShopGuide:this.showShopGuide})):this.activeTab===`rival`&&(this.screenEl.innerHTML=fe(e,{rivalTab:this.rivalTab,rivalAchTab:this.rivalAchTab}));if(this.lastRenderedTab=this.activeTab,t){if(n>0&&(this.screenEl.scrollTop=n),i>0&&!(this.activeTab===`wa`&&this.activeWaMsgId)){let e=this.screenEl.querySelector(`.phone-scroll-body`);e&&(e.scrollTop=i)}if(o!==null){let e=document.getElementById(`phone-installment-input`);if(e&&(e.value=o,s&&(e.focus({preventScroll:!0}),c!==null&&l!==null)))try{e.setSelectionRange(c,l)}catch{}}}}rivalAchTab=`active`;handleScreenClick(e){_e(e,this)}};export{v as _,te as a,F as c,ie as d,z as f,b as g,A as h,V as i,re as l,j as m,Z as n,B as o,ae as p,X as r,I as s,Re as t,ne as u,_ as v,y};