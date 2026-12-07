const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');
const { run, get, all, initialiser } = require('./db');

const app = express();
const serveur = http.createServer(app);
const io = new Server(serveur);
const PORT=process.env.PORT || 3000;
const CODE_ADMIN = process.env.CODE_ADMIN || 'uac2026';
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const EN_JEU = ['MT1', 'MT2'];
const EN_DIRECT = ['MT1', 'PAUSE','MT2'];
const SUIVANT ={
	A_VENIR:'MT1',
	MT1:'PAUSE',
	PAUSE:'MT2',
	MT2:'TERMINE'
};
const EVENEMENT_AUTO ={
	MT1:'COUP_ENVOI',
	PAUSE:'MI_TEMPS',
	MT2:'REPRISE',
	TERMINE:'FIN'
};
const TYPES_MANUELS =['BUT','CARTON_JAUNE', 'CARTON_ROUGE'];

function route(fonction){
	return (req, res)=>{
		fonction(req,res).catch((err)=>{
			console.error(err);
			res.status(500).json({ erreur: 'Erreur interne du serveur'});
		});
	};
}

function verifierAdmin(req, res, suite){
	if(req.get('x-code-admin') === CODE_ADMIN) return suite();
	res.status(401).json({ erreur: 'Code administrateur incorrect' });
}

function minuteActuelle(match){
	if(!EN_JEU.includes(match.statut) || !match.debut_periode) return null;
	const ecoule = Math.floor((Date.now() - match.debut_periode) / 60000);
	return match.minute_base + ecoule + 1;
}

const SQL_MATCH =`
	SELECT m.*,
			d.nom AS nom_dom, d.sigle AS sigle_dom, d.couleur AS couleur_dom,
			e.nom AS nom_ext, d.sigle AS sigle_ext, d.couleur AS couleur_ext
	FROM matchs m 
	JOIN equipes d ON d.id = m.equipe_dom
	JOIN equipes e ON e.id = m.equipe_ext`;

async function matchComplet(id){
	const match = await get(SQL_MATCH + ' WHERE m.id =?', [id]);
	if(!match) return null;
	match.evenements = await all(
		'SELECT * FROM evenements WHERE match id = ? ORDER BY id ASC', [id]
	);
	match.heure_serveur = Date.now();
	return match;
}

async function calculerClassement(){
	const equipes = await all('SELECT * FROM equipes');
	const matchs = await all("SELECT * FROM matchs WHERE statut ='TERMINE'");
	const table ={};
	for (const e of equipes){
		table[e.id] ={id: e.id, nom: e.nom, sigle: e.sigle,
			couleur: e.couleur, j:0, g:0, n:0, p:0, 
			bp:0,bc:0, diff:0, pts:0};
	}
	for (const m of matchs){
		const d = table[m.equipe_dom], x = table[m.equipe_ext];
		d.j++; x.j++;
		d.bp += m.score_dom; d.bc +=m.score_ext;
		x.bp +=m.score_ext; x.bc +=m.score_dom;
		if(m.score_dom > m.score_ext){
			d.g++; x.p++; d.pts +=3;
		}
		else if (m.score_dom < m.score_ext){
			x.g++; d.p++; x.pts +=3;
		}
		else{
			d.n++; x.n++; d.pts +=1; x.pts +=1;
		}
	}
	const lignes = Object.values(table);
	lignes.forEach((ligne)=>{
		ligne.diff = ligne.bp - ligne.bc;
	});
	lignes.sort((a,b)=>{
		b.pts - a.pts || b.diff - a.diff || b.bp - a.bp
	});
	return lignes;
}

async function diffuserMatch(id){
	const match = await matchComplet(id);
	io.emit('match_maj', match);
	if(match.statut === 'TERMINE'){
		io.emit('classement_maj', await calculerClassement());
	}
	return match;
}

app.get('/api/equipes', route(async (req, res)=>{
	res.json(await all("SELECT * FROM equipes ORDER BY nom"));
}));

app.get('/api/matchs', route(async (req, res)=>{
	const matchs = await all(SQL_MATCH + ` ORDER BY 
	CASE WHEN m.statut IN ('MT1', 'PAUSE', 'MT2') THEN 0 WHEN m.statut ='A_VENIR' THEN 1
	ELSE 2 END, m.date_prevue`);
	const heure = Date.now();
	matchs.forEach((m) =>{
		m.heure_serveur = heure;
	});
	res.json(matchs);
}));

app.get('/api/matchs/:id', route(async (req, res)=>{
	const match = await matchComplet(req.params.id);
	if(!match) return res.status(404).json({erreur: 'Match introuvable'});
	res.json(match);
}));

app.get('/api/classement', route(async (req, res)=>{
	res.json(await calculerClassement());
}));

app.post('/api/verifier-code', verifierAdmin, (req, res)=>{
	res.json({ok:true});
});

app.post('/api/equipes', verifierAdmin, route(async (req,res)=>{
	const nom = String(req.body.nom || '').trim();
	const sigle = String(req.body.sigle || '').trim().toUpperCase().slice(0,8);
	const couleur = /^#[0-9a-fA-F]{6}$/.test(req.body.couleur) ? req.body.couleur:'#1d4e89';
	if(!nom || !sigle) return res.status(400).json({erreur:'Nom et sigle obligatoire'});
	try{
		const r = await run('INSERT INTO equipes (nom, sigle, couleur) VALUES (?,?,?)',
			[nom, sigle, couleur]);
		io.emit('equipe_maj');
		res.status(201).json({id: r.id, nom, sigle, couleur});
	}catch(err){
		res.status(400).json({erreur: 'Cette equipe existe deja'});
	}
}));

app.post('/api/matchs', verifierAdmin, route(async (req, res)=>{
	const dom =Number(req.body.equipe_dom);
	const ext = Number(req.body.equipe_ext);
	if(!dom || !ext || dom === ext){
		return res.status(400).json({erreur :'Chosir les equipes differentes'});
	}
	const lieu = String(req.body.lieu || "Terrain de l'UAC").trim();
	const date = String(req.body.date_prevue || new Date().toISOString());
	const r = await run('INSERT INTO matchs (equipe_dom, equipe_ext, lieu, date_prevue) VALUES (?,?,?,?)', [dom, ext, lieu, date]);
	res.status(201).json(await diffuserMatch(r.id));
}));

app.post('/api/matchs/:id/statut', verifierAdmin, 
	route(async (req,res)=>{
		const match = await get('SELECT * FROM matchs WHERE id =?', [req.params.id]);
		if(!match) return res.status(404).json({erreur : 'Match introuvable'});
		const nouveau = SUIVANT[match.statut];
		if(!nouveau) return res.status(400).json({erreur: 'Le match est deja terminé'});
		const debut = EN_JEU.includes(nouveau) ? Date.now(): null;
		const base = nouveau === 'MT2' ? 45 : 0;
		const minute =minuteActuelle(match);
		await run('UPDATE matchs SET statut=?,debut_periode=?, minute_base=? WHERE id=?', 
			[nouveau, debut, base, match.id]);
		await run('INSERT INTO evenements (match_id, type, minute, cree_le) VALUES (?,?,?,?)',
			[match.id, EVENEMENT_AUTO[nouveau], 
			nouveau==='MT2' ? 46 : (nouveau=== 'MT1' ? 1: minute), new Date().toISOString()]);
		res.json(await diffuserMatch(match.id));
	}));

app.post('/api/matchs/:id/evenements', verifierAdmin, route(async (req, res)=>{
	const match = await get('SELECT * FROM matchs WHERE id =?', [req.params.id]);
	if(!match) return res.status(404).json({erreur: 'Match introuvable'});
	if(!EN_JEU.includes(match.statut)){
		return res.status(400).json({erreur:"Le match n'est pas en cours de jeu"});
	}
	const type = req.body.type;
	const equipe = Number(req.body.equipe_id);
	const joueur = String(req.body.joueur || '').trim().slice(0, 60);
	if(!TYPES_MANUELS.includes(type)) return res.status(400).json({erreur: 
		"Type d'evenement inconnu"});
	if(equipe !== match.equipe_dom && equipe !== match.equipe_ext){
		return res.status(400).json({erreur :'Cette equipe ne joue pas ce match'});
	}
	const minute =minuteActuelle(match);
	await run('INSERT INTO evenements (match_id,type,equipe_id,joueur,minute,cree_le) VALUES (?,?,?,?,?,?)',
		[match.id, type, equipe, joueur || null, minute, new Date().toISOString()]);
	if(type === 'BUT'){
		const colonne = equipe === match.equipe_dom ? 'score_dom' : 'score_ext';
		await run(`UPDATE matchs SET ${colonne} = ${colonne} + 1 WHERE id =?`,[match.id]);
	}
	res.status(201).json(await diffuserMatch(match.id));
}));

app.delete('/api/matchs/:id/evenements/dernier', verifierAdmin, route(async (req,res)=>{
	const match = await get('SELECT * FROM matchs WHERE id =?',[req.params.id]);
	if(!match) return res.status(404).json({erreur: 'Match introuvable'});
	const ev = await get(
	`SELECT * FROM evenements WHERE match_id =? AND type IN ('BUT', 'CARTON_JAUNE',
	'CARTON_ROUGE') ORDER BY id DESC LIMIT 1`, [match.id]
	);
	if(!ev) return res.status(400).json({erreur: 'Rien à annuler'});
	await run('DELETE FROM evenements WHERE id=?',[ev.id]);
	if(ev.type === 'BUT'){
		const colonne = ev.equipe_id === match.equipe_dom ? 'score_dom' : 'score_ext';
		await run(`UPDATE matchs SET ${colonne}=MAX(${colonne} - 1,0) WHERE id=?`, 
			[match.id]);
	}
	res.json(await diffuserMatch(match.id));
}));

io.on('connection', (socket)=>{
	io.emit('spectateurs', io.engine.clientsCount);
	socket.on('disconnect', ()=>{
		io.emit('spectateurs', io.engine.clientsCount);
	});
});

initialiser()
	.then(()=>{
		serveur.listen(PORT, ()=>{
			console.log(`UAC Score en direct: http://localhost:${PORT}`);
			console.log(`Table de marque : http://localhost:${PORT}/admin.html`);
		});
	})
	.catch((err)=>{
		console.error('Impossible de lancer la BDD', err);
		process.exit(1);
	});

	
