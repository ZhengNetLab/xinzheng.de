/* Knowledge Base star atlas (links.html).

   The content comes from _data/atlas.yml and the positions from _data/atlas_layout.yml. The page hands
   both over as JSON. The sky is drawn on a canvas, and everything a visitor can press is a real button
   laid over it. Progress lives in memory only: nothing is stored on the visitor's device, and nothing
   is loaded from other servers. */
(function () {
  "use strict";

  class Atlas {
    constructor(el, canvas, raw) {
      this.el = el;
      this.cv = canvas;
      this.raw = raw;
      this.rt = null;
      this.ui = null;
      this.v = null;
      this.state = {
        found: ["home"],
        focus: "",
        sel: "",
        open: false,
        moving: false,
        toast: "",
        toastN: 0,
        vw: 1280,
        vh: 800,
      };
      this._q = [];
      this._busy = false;
      this._wait = false;
    }

    /* ---------- state: changes are collected, applied together, and then the page and the sky follow ---------- */
    setState(patch) {
      var self = this;
      this._q.push(patch);
      if (this._busy || this._wait) return;
      this._wait = true;
      Promise.resolve().then(function () {
        self._wait = false;
        self.flush();
      });
    }
    flush() {
      if (this._busy) return;
      this._busy = true;
      var n = 0;
      while (this._q.length && n++ < 25) {
        var next = Object.assign({}, this.state);
        this._q.splice(0).forEach(function (p) {
          Object.assign(next, p);
        });
        this.state = next;
        this.render();
        this.updated();
      }
      this._busy = false;
    }
    mount() {
      var el = this.el,
        one = function (s) {
          return el.querySelector(s);
        };
      this.fit();
      this.state.vw = Math.max(240, Math.round(this.cv.clientWidth || window.innerWidth));
      this.state.vh = Math.max(240, Math.round(this.cv.clientHeight || window.innerHeight));
      this.ui = {
        spots: one(".atlas-spots"),
        spotEls: {},
        spotMap: {},
        back: one(".atlas-back"),
        crumb: one(".atlas-crumb"),
        place: one(".atlas-place"),
        nStars: one(".n-stars"),
        tStars: one(".t-stars"),
        nLanes: one(".n-lanes"),
        tLanes: one(".t-lanes"),
        nGal: one(".n-gal"),
        tGal: one(".t-gal"),
        all: one(".atlas-all"),
        reset: one(".atlas-reset"),
        toast: one(".atlas-toast"),
        hint: one(".atlas-hint"),
        card: one(".atlas-card"),
        head: one(".atlas-card-head"),
        close: one(".atlas-close"),
        kind: one(".atlas-card-kindname"),
        where: one(".atlas-card-where"),
        title: one(".atlas-card-title"),
        more: one(".atlas-card-more"),
        body: one(".atlas-card-body"),
        meta: one(".atlas-card-meta"),
        note: one(".atlas-card-note"),
        linkRow: one(".atlas-card-link"),
        link: one(".atlas-card-link a"),
        lanes: one(".atlas-card-lanes"),
        chips: one(".atlas-chips"),
        chipMap: {},
        chipSig: null,
        shown: "",
      };
      this.bind();
      this.render();
      this.start();
      this.flush();
      el.classList.add("is-ready");
    }
    /* the atlas fills the window below the site header, so it needs to know where it starts */
    fit() {
      var r = this.el.getBoundingClientRect();
      this.el.style.setProperty("--atlas-top", Math.max(0, Math.round(r.top + (window.pageYOffset || 0))) + "px");
    }
    /* on a phone the atlas is as tall as the screen: a tap inside it brings all of it into view */
    settle() {
      var rt = this.rt;
      if (!rt || rt.vw >= 640) return;
      if (Math.abs(this.el.getBoundingClientRect().top) > 6)
        this.el.scrollIntoView({ block: "start", behavior: rt.calm ? "auto" : "smooth" });
    }
    resized() {
      var cv = this.cv,
        rt = this.rt;
      if (!cv || !rt) return;
      this.fit();
      if (Math.max(240, Math.round(cv.clientWidth)) !== rt.vw || Math.max(240, Math.round(cv.clientHeight)) !== rt.vh)
        this.measure();
    }
    bind() {
      var self = this,
        ui = this.ui;
      var spotOf = function (e) {
        var b = e.target.closest ? e.target.closest("button") : null;
        return b ? ui.spotMap[b.getAttribute("data-id")] : null;
      };
      ui.spots.addEventListener("click", function (e) {
        var s = spotOf(e);
        if (s) {
          s.pick();
          self.settle();
        }
      });
      ["mouseover", "focusin"].forEach(function (t) {
        ui.spots.addEventListener(t, function (e) {
          var s = spotOf(e);
          if (s) s.over();
        });
      });
      ["mouseout", "focusout"].forEach(function (t) {
        ui.spots.addEventListener(t, function (e) {
          var s = spotOf(e);
          if (s) s.out();
        });
      });
      this.cv.addEventListener("click", function () {
        self.v.clearSel();
      });
      ui.back.addEventListener("click", function () {
        self.v.back();
        self.settle();
      });
      ui.all.addEventListener("click", function () {
        self.v.revealAll();
        self.settle();
      });
      ui.reset.addEventListener("click", function () {
        self.v.reset();
        self.settle();
      });
      ui.head.addEventListener("click", function () {
        self.v.toggleCard();
      });
      ui.close.addEventListener("click", function () {
        self.v.clearSel();
      });
      ui.chips.addEventListener("click", function (e) {
        var b = e.target.closest ? e.target.closest("button") : null,
          go = b ? ui.chipMap[b.getAttribute("data-id")] : null;
        if (go) {
          go();
          self.settle();
        }
      });
      this.el.addEventListener("keydown", function (e) {
        if (e.key !== "Escape") return;
        if (self.state.sel) self.v.clearSel();
        else if (self.state.focus) self.v.back();
      });
    }

    /* ---------- the page: buttons, bars and the details card follow what view() says ---------- */
    render() {
      var v = (this.v = this.view()),
        ui = this.ui,
        c = v.card,
        want = {},
        i,
        el,
        s;
      var put = function (node, text) {
        text = String(text);
        if (node.textContent !== text) node.textContent = text;
      };
      for (i = 0; i < v.spots.length; i++) want[v.spots[i].id] = v.spots[i];
      Object.keys(ui.spotEls).forEach(function (id) {
        if (!want[id]) {
          ui.spots.removeChild(ui.spotEls[id]);
          delete ui.spotEls[id];
        }
      });
      for (i = 0; i < v.spots.length; i++) {
        s = v.spots[i];
        el = ui.spotEls[s.id];
        if (!el) {
          el = ui.spotEls[s.id] = document.createElement("button");
          el.type = "button";
          el.className = "atlas-spot";
          el.setAttribute("data-id", s.id);
        }
        el.style.left = s.left;
        el.style.top = s.top;
        el.style.width = el.style.height = s.size;
        if (el.getAttribute("aria-label") !== s.aria) el.setAttribute("aria-label", s.aria);
        if (ui.spots.children[i] !== el) ui.spots.insertBefore(el, ui.spots.children[i] || null);
      }
      ui.spotMap = want;
      /* the key to the kinds of star is only needed where stars are, inside a galaxy */
      this.el.classList.toggle("is-universe", !v.canBack);
      ui.back.hidden = !v.canBack;
      if (v.canBack) ui.back.setAttribute("aria-label", v.backAria);
      put(ui.crumb, v.crumb);
      put(ui.place, v.place);
      put(ui.hint, v.hint);
      put(ui.nStars, v.nStars);
      put(ui.tStars, v.tStars);
      put(ui.nLanes, v.nLanes);
      put(ui.tLanes, v.tLanes);
      put(ui.nGal, v.nGal);
      put(ui.tGal, v.tGal);
      if (v.hasToast) {
        put(ui.toast, v.toast);
        ui.toast.className = v.toastCls;
        ui.toast.style.left = v.toastLeft;
        ui.toast.style.top = v.toastTop;
        ui.toast.style.whiteSpace = v.toastWrap;
      } else if (ui.toast.textContent) {
        ui.toast.textContent = "";
        ui.toast.className = "atlas-toast";
      }
      ui.card.hidden = !v.hasCard;
      if (!v.hasCard) {
        ui.shown = "";
        return;
      }
      ui.card.style.setProperty("--kind", c.color);
      put(ui.kind, c.kind);
      put(ui.where, c.where);
      put(ui.title, c.title);
      ui.head.setAttribute("aria-expanded", c.expanded);
      ui.more.hidden = !c.shut;
      ui.body.hidden = !c.open;
      ui.meta.hidden = !c.hasMeta;
      put(ui.meta, c.meta);
      ui.note.hidden = !c.hasNote;
      put(ui.note, c.note);
      ui.linkRow.hidden = !c.hasUrl;
      if (c.hasUrl) {
        if (ui.link.getAttribute("href") !== c.url) ui.link.setAttribute("href", c.url);
        put(ui.link, c.linkText);
      }
      var sig = c.links
        .map(function (l) {
          return l.id + "|" + l.label + "|" + l.line + "|" + l.color;
        })
        .join("\n");
      if (sig !== ui.chipSig) {
        ui.chipSig = sig;
        ui.chips.textContent = "";
        c.links.forEach(function (l) {
          var b = document.createElement("button"),
            dot = document.createElement("span");
          b.type = "button";
          b.className = "atlas-chip" + (l.line === "dashed" ? " is-unknown" : "");
          b.setAttribute("data-id", l.id);
          dot.className = "atlas-dot";
          dot.setAttribute("aria-hidden", "true");
          dot.style.background = l.color;
          b.appendChild(dot);
          b.appendChild(document.createTextNode(l.label));
          ui.chips.appendChild(b);
        });
      }
      ui.chipMap = {};
      c.links.forEach(function (l) {
        ui.chipMap[l.id] = l.go;
      });
      ui.lanes.hidden = !c.links.length;
      if (ui.shown !== this.state.sel) {
        ui.shown = this.state.sel;
        ui.card.scrollTop = 0;
      }
    }

    /* ---------- content ---------- */
    data() {
      if (this._d) return this._d;
      var raw = this.raw,
        base = raw.base || "",
        TYPE = { question: "q", person: "person", source: "src", concept: "con", work: "mine" };
      var N = {},
        G = {},
        near = {},
        deg = {},
        own = { "": [] },
        kids = { "": [] },
        chain = {},
        anc = {},
        leaves = {},
        desc = { "": [] };
      /* galaxies come first, so that a cluster always finds its galaxy */
      var groups = raw.content.groups.map(function (g) {
        return { id: g.id, name: g.name, parent: g.parent || "", word: g.parent ? "cluster" : "galaxy" };
      });
      groups = groups
        .filter(function (g) {
          return !g.parent;
        })
        .concat(
          groups.filter(function (g) {
            return g.parent;
          }),
        );
      groups.forEach(function (g) {
        G[g.id] = g;
        own[g.id] = [];
        kids[g.id] = [];
        leaves[g.id] = [];
        desc[g.id] = [];
        desc[""].push(g.id);
      });
      groups.forEach(function (g) {
        kids[g.parent].push(g.id);
        var p = g.parent;
        while (p) {
          anc[g.id + ">" + p] = true;
          desc[p].push(g.id);
          p = G[p].parent;
        }
      });
      var nodes = raw.content.stars
        .filter(function (s) {
          return !s.group || G[s.group];
        })
        .map(function (s) {
          var url = s.url || "";
          if (url.charAt(0) === "/") url = base + url;
          return {
            id: s.id,
            k: TYPE[s.type] || "con",
            g: s.group || "",
            label: s.label,
            short: s.short || "",
            title: s.title || "",
            kind: s.kind || "",
            meta: s.meta || "",
            note: s.note || "",
            url: url,
            link: s.link || "Open the link",
          };
        });
      nodes.forEach(function (n) {
        N[n.id] = n;
        near[n.id] = [];
        deg[n.id] = 0;
        own[n.g].push(n.id);
        var c = [n.id],
          p = n.g;
        while (p) {
          c.push(p);
          leaves[p].push(n.id);
          p = G[p].parent;
        }
        chain[n.id] = c;
      });
      if (!N.home) throw new Error("atlas: the home star is missing");
      var edges = raw.content.lanes.filter(function (e) {
        return N[e[0]] && N[e[1]] && e[0] !== e[1];
      });
      edges.forEach(function (e) {
        near[e[0]].push(e[1]);
        near[e[1]].push(e[0]);
        deg[e[0]]++;
        deg[e[1]]++;
      });
      var side = function (S) {
        S = S || {};
        return { body: S.groups || {}, at: S.stars || {}, bend: S.bend || {} };
      };
      var lay = { l: side(raw.layout.wide), p: side(raw.layout.tall) };
      this._d = {
        nodes: nodes,
        groups: groups,
        edges: edges,
        lay: lay,
        N: N,
        G: G,
        near: near,
        deg: deg,
        own: own,
        kids: kids,
        chain: chain,
        anc: anc,
        leaves: leaves,
        desc: desc,
        KW: { q: "question", person: "person", src: "source", con: "concept", mine: "work" },
        HEX: { q: "#ffffff", person: "#afd4fd", src: "#f4d8ab", con: "#aef0d9", mine: "#f49bb7" },
        RGB: { q: "249,238,221", person: "175,212,253", src: "244,216,171", con: "174,240,217", mine: "244,155,183" },
      };
      return this._d;
    }

    /* ---------- where things are ---------- */
    layout(portrait) {
      var key = portrait ? "p" : "l";
      this._L = this._L || {};
      if (this._L[key]) return this._L[key];
      var d = this.data(),
        S = d.lay[key],
        pos = {},
        body = {},
        box = {};
      d.groups.forEach(function (g) {
        var b =
            S.body[g.id] || (g.parent ? { x: 0, y: 0, R: 0.25, phi: 0, q: 1 } : { x: 0, y: 0, R: 150, phi: 0, q: 0.7 }),
          o;
        if (g.parent) {
          var pb = body[g.parent];
          o = { x: pb.x + b.x * pb.R, y: pb.y + b.y * pb.R, R: b.R * pb.R, phi: b.phi, q: b.q };
        } else o = { x: b.x, y: b.y, R: b.R, phi: b.phi, q: b.q };
        var c = Math.cos(o.phi),
          s = Math.sin(o.phi);
        o.ex = o.R * Math.sqrt(c * c + o.q * o.q * s * s);
        o.ey = o.R * Math.sqrt(s * s + o.q * o.q * c * c);
        o.rr = Math.min(o.ex, o.ey);
        body[g.id] = o;
      });
      d.nodes.forEach(function (n) {
        var i = n.g ? d.own[n.g].indexOf(n.id) : 0,
          o = S.at[n.id] || (n.g ? [0.75 * Math.cos(i * 2.4), 0.75 * Math.sin(i * 2.4)] : [0, 0]);
        if (!n.g) pos[n.id] = { x: o[0], y: o[1] };
        else {
          var b = body[n.g];
          pos[n.id] = { x: b.x + o[0] * b.R, y: b.y + o[1] * b.R };
        }
      });
      var mk = function () {
        return { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
      };
      var add = function (b, x0, y0, x1, y1) {
        if (x0 < b.x0) b.x0 = x0;
        if (y0 < b.y0) b.y0 = y0;
        if (x1 > b.x1) b.x1 = x1;
        if (y1 > b.y1) b.y1 = y1;
      };
      var fin = function (b, minW, minH) {
        return {
          cx: (b.x0 + b.x1) / 2,
          cy: (b.y0 + b.y1) / 2,
          w: Math.max(b.x1 - b.x0, minW),
          h: Math.max(b.y1 - b.y0, minH),
        };
      };
      var u = mk();
      d.kids[""].forEach(function (id) {
        var b = body[id];
        add(u, b.x - b.ex * 0.95, b.y - b.ey * 0.95, b.x + b.ex * 0.95, b.y + b.ey * 0.95);
      });
      d.own[""].forEach(function (id) {
        var p = pos[id];
        add(u, p.x - 46, p.y - 26, p.x + 46, p.y + 26);
      });
      box[""] = fin(u, 10, 10);
      d.groups.forEach(function (g) {
        var bx = mk(),
          me = body[g.id];
        d.own[g.id].forEach(function (id) {
          var p = pos[id];
          add(bx, p.x, p.y, p.x, p.y);
        });
        d.kids[g.id].forEach(function (c) {
          var cb = body[c];
          add(bx, cb.x - cb.R, cb.y - cb.R, cb.x + cb.R, cb.y + cb.R);
        });
        box[g.id] = fin(bx, me.R * 0.9, me.R * 0.9);
      });
      this._L[key] = { pos: pos, body: body, box: box, bend: S.bend || {} };
      return this._L[key];
    }
    geom(vw, vh, card) {
      var phone = vw < 640,
        top = phone ? 92 : 80,
        bottom = phone ? (card ? 132 : 72) : 56,
        side = phone ? 8 : 24,
        left = !phone && card && vw >= 980 ? 416 : side,
        uh = vh - top - bottom,
        uw = vw - left - side;
      return {
        phone: phone,
        top: top,
        bottom: bottom,
        side: side,
        left: left,
        uw: uw,
        uh: uh,
        ox: left + uw / 2,
        oy: top + uh / 2,
        portrait: vw / vh < 0.92,
      };
    }
    /* a rough height of the open details card, to keep the chosen star clear of it where the card lies over the sky */
    cardH(id) {
      var d = this.data(),
        m = this.model(),
        n = d.N[id],
        inner = 352,
        h = 56 + Math.ceil(((n.title || n.label).length * 10.4) / (inner - 52)) * 22,
        x = 0,
        rows = 1;
      if (n.meta) h += Math.ceil((n.meta.length * 6.4) / inner) * 18 + 8;
      if (n.note) h += Math.ceil((n.note.length * 7.2) / inner) * 21 + 8;
      if (n.url) h += 30;
      d.near[id].forEach(function (o) {
        if (!m.up[o] && !m.reach[o]) return;
        var cw = 40 + 7.4 * (m.up[o] ? (d.N[o].short || d.N[o].label).length : d.N[o].g === n.g ? 15 : 32);
        if (x && x + cw > inner) {
          rows++;
          x = 0;
        }
        x += cw + 8;
      });
      return h + 40 + rows * 52 + 14;
    }
    target(focus, sel, open, vw, vh) {
      var g0 = this.geom(vw, vh, false),
        g = this.geom(vw, vh, !!sel),
        L = this.layout(g.portrait),
        ub = L.box[""],
        b = L.box[focus] || ub;
      var zu = Math.min((g0.uw - 20) / ub.w, (g0.uh - 58) / ub.h),
        z = Math.min((g.uw - 20) / ub.w, (g.uh - 58) / ub.h),
        cy = b.cy + 12 / z;
      if (focus) {
        var deep = this.data().G[focus].parent ? 1 : 0;
        /* the names under the lowest stars need room above the markers at the bottom edge */
        z = Math.min((g.uw - (g.phone ? 116 : 150)) / b.w, (g.uh - 156) / b.h);
        z = Math.max(zu * 1.7, Math.min(zu * (deep ? 12 : 4.6), z));
        cy = b.cy + 16 / z;
      }
      var T = { x: b.cx, y: cy, z: z, ox: g.ox, oy: g.oy, zu: zu };
      if (sel && L.pos[sel] && (open || !g.phone)) {
        var p = L.pos[sel],
          sx = (p.x - T.x) * z + T.ox,
          sy = (p.y - T.y) * z + T.oy;
        var cardTop = g.phone ? vh * 0.52 - 8 : vh - 54 - Math.min(vh - 150, open ? this.cardH(sel) : 110),
          room = g.phone ? 100 : 84;
        if (g.phone ? sy > cardTop - room : vw < 980 && sx < 490 && sy > cardTop - room)
          T.y += (sy - (cardTop - room)) / z;
      }
      return T;
    }

    /* ---------- what is known ---------- */
    model() {
      var s = this.state;
      if (this._m && this._mf === s.found) return this._m;
      var d = this.data(),
        up = {},
        reach = {},
        lanes = 0,
        gs = {},
        done = 0;
      s.found.forEach(function (id) {
        up[id] = true;
      });
      d.edges.forEach(function (e) {
        var a = up[e[0]],
          b = up[e[1]];
        if (a && b) lanes++;
        else if (a) reach[e[1]] = true;
        else if (b) reach[e[0]] = true;
      });
      d.groups.forEach(function (g) {
        var lv = d.leaves[g.id],
          f = 0,
          r = 0;
        lv.forEach(function (id) {
          if (up[id]) f++;
          else if (reach[id]) r++;
        });
        gs[g.id] = { found: f, total: lv.length, reach: r, named: f > 0, seen: f > 0 || r > 0, full: f === lv.length };
        if (!g.parent && f === lv.length) done++;
      });
      this._mf = s.found;
      this._m = { up: up, reach: reach, lanes: lanes, gs: gs, done: done, lv: {} };
      return this._m;
    }
    rep(id, lv) {
      var d = this.data(),
        ch = d.chain[id];
      for (var i = ch.length - 1; i >= 0; i--) {
        var c = ch[i];
        if (c !== lv && !d.anc[lv + ">" + c]) return c;
      }
      return id;
    }
    isEnt(r, lv) {
      var d = this.data();
      return d.N[r] ? d.N[r].g === lv : d.G[r].parent === lv;
    }
    ent(L, id) {
      var p = L.pos[id];
      if (p) return { x: p.x, y: p.y, R: 0, rr: 0 };
      return L.body[id];
    }
    nameOf(r) {
      var d = this.data(),
        m = this.model();
      if (d.N[r]) return m.up[r] ? d.N[r].short || d.N[r].label : "Unknown " + d.KW[d.N[r].k];
      return m.gs[r].named ? d.G[r].name : "Unknown " + d.G[r].word;
    }
    lanes(lv) {
      var m = this.model();
      if (m.lv[lv]) return m.lv[lv];
      var d = this.data(),
        s = this.state,
        self = this,
        idx = {},
        by = {},
        out = [];
      s.found.forEach(function (id, i) {
        idx[id] = i;
      });
      d.edges.forEach(function (e, ei) {
        var a = e[0],
          b = e[1],
          ra = self.rep(a, lv),
          rb = self.rep(b, lv);
        if (ra === rb) return;
        if (!self.isEnt(ra, lv) && !self.isEnt(rb, lv)) return;
        var ua = m.up[a],
          ub = m.up[b];
        if (!ua && !ub) return;
        var k = ra < rb ? ra + "~" + rb : rb + "~" + ra,
          rec = by[k];
        if (!rec) {
          rec = by[k] = { key: k, st: 0, n: 0, src: ra, dst: rb, side: ei % 2 ? 1 : -1, h: (ei * 0.37) % 1, age: -1 };
          out.push(rec);
        }
        if (ua && ub) {
          var newer = Math.max(idx[a], idx[b]);
          rec.n++;
          if (rec.st < 2 || newer > rec.age) {
            rec.st = 2;
            rec.age = newer;
            rec.src = idx[a] < idx[b] ? ra : rb;
            rec.dst = idx[a] < idx[b] ? rb : ra;
          }
        } else if (rec.st < 2) {
          rec.st = 1;
          rec.src = ua ? ra : rb;
          rec.dst = ua ? rb : ra;
        }
      });
      m.lv[lv] = out;
      return out;
    }
    edgePoint(g, vw, vh, px, py) {
      var cx = g.ox,
        cy = g.oy,
        x0 = g.left + 26,
        x1 = vw - g.side - 26,
        y0 = g.top + 14,
        y1 = vh - g.bottom - 16,
        dx = px - cx,
        dy = py - cy,
        t = 1e9;
      if (dx > 0) t = Math.min(t, (x1 - cx) / dx);
      if (dx < 0) t = Math.min(t, (x0 - cx) / dx);
      if (dy > 0) t = Math.min(t, (y1 - cy) / dy);
      if (dy < 0) t = Math.min(t, (y0 - cy) / dy);
      if (t > 1) t = 1;
      return { x: cx + dx * t, y: cy + dy * t, ang: Math.atan2(dy, dx), out: t < 1 };
    }
    outside(lv) {
      var self = this,
        seen = {},
        out = [];
      this.lanes(lv).forEach(function (ln) {
        [ln.src, ln.dst].forEach(function (r) {
          if (seen[r] || self.isEnt(r, lv)) return;
          seen[r] = 1;
          out.push({ id: r, st: ln.st });
        });
      });
      return out;
    }

    /* ---------- actions ---------- */
    say(msg) {
      var self = this,
        rt = this.rt;
      if (!msg) return {};
      if (rt) {
        clearTimeout(rt.tt);
        rt.tt = setTimeout(function () {
          self.setState({ toast: "" });
        }, 3300);
      }
      return { toast: msg, toastN: this.state.toastN + 1 };
    }
    chart(id) {
      var s = this.state,
        m = this.model(),
        d = this.data(),
        rt = this.rt;
      if (m.up[id] || !m.reach[id]) return;
      var now = performance.now(),
        ch = d.chain[id],
        up2 = {},
        msg = "",
        i,
        gid;
      Object.keys(m.up).forEach(function (k) {
        up2[k] = true;
      });
      up2[id] = true;
      if (rt) rt.born[id] = now;
      for (i = ch.length - 1; i >= 1; i--) {
        gid = ch[i];
        if (
          d.leaves[gid].every(function (x) {
            return up2[x];
          })
        ) {
          if (rt) rt.done[gid] = now;
          if (!msg) msg = d.G[gid].name + " is fully charted";
        }
      }
      if (!msg)
        for (i = ch.length - 1; i >= 1; i--) {
          gid = ch[i];
          if (m.gs[gid].found === 0) {
            msg = (d.G[gid].word === "galaxy" ? "Galaxy" : "Cluster") + " identified: " + d.G[gid].name;
            break;
          }
        }
      var topOf = function (x) {
          var c = d.chain[x];
          return c[c.length - 1];
        },
        mine = topOf(id);
      if (!msg) {
        var fresh = "";
        d.near[id].forEach(function (o) {
          if (!m.up[o]) return;
          var t = topOf(o);
          if (t === mine) return;
          var had = d.edges.some(function (e) {
            return (
              m.up[e[0]] &&
              m.up[e[1]] &&
              ((topOf(e[0]) === mine && topOf(e[1]) === t) || (topOf(e[1]) === mine && topOf(e[0]) === t))
            );
          });
          if (!had) fresh = t;
        });
        if (fresh)
          msg =
            "New lane: " +
            (d.G[mine] ? d.G[mine].name : d.N[mine].short) +
            " ⇄ " +
            (d.G[fresh] ? d.G[fresh].name : d.N[fresh].short);
      }
      if (!msg)
        d.near[id].forEach(function (o) {
          if (up2[o]) return;
          var t = topOf(o);
          if (d.G[t] && t !== mine && !m.gs[t].seen) msg = "Signal detected from an unknown galaxy";
        });
      var st = this.say(msg);
      st.found = s.found.concat([id]);
      st.sel = id;
      st.open = s.vw >= 640;
      this.setState(st);
    }
    pick(id) {
      this.setState({ sel: id, open: true });
    }
    enter(g) {
      if (this.state.focus === g) return;
      this.setState({ focus: g, sel: "", open: false, moving: true });
    }
    goNode(id) {
      var d = this.data(),
        m = this.model(),
        s = this.state,
        g = d.N[id].g,
        rt = this.rt;
      if (rt) rt.ping[id] = performance.now() + (g !== s.focus ? 900 : 0);
      this.setState({ focus: g, sel: m.up[id] ? id : "", open: !!m.up[id], moving: g !== s.focus });
    }
    flyTo(r) {
      var d = this.data();
      if (d.N[r]) this.goNode(r);
      else this.enter(r);
    }

    /* ---------- what the page shows ---------- */
    view() {
      var self = this,
        d = this.data(),
        s = this.state,
        m = this.model(),
        vw = s.vw,
        vh = s.vh;
      var g = this.geom(vw, vh, !!s.sel),
        L = this.layout(g.portrait),
        T = this.target(s.focus, s.sel, s.open, vw, vh);
      var X = function (x) {
          return (x - T.x) * T.z + T.ox;
        },
        Y = function (y) {
          return (y - T.y) * T.z + T.oy;
        };
      var spots = [];
      if (!s.moving) {
        var add = function (id, x, y, size, aria, pick) {
          if (x < g.left - 20 || y < g.top - 26 || x > vw - 4 || y > vh - 10) return;
          spots.push({
            id: id,
            left: x.toFixed(1) + "px",
            top: y.toFixed(1) + "px",
            size: Math.round(size) + "px",
            aria: aria,
            pick: pick,
            over: function () {
              if (self.rt) self.rt.hover = id;
            },
            out: function () {
              if (self.rt && self.rt.hover === id) self.rt.hover = "";
            },
          });
        };
        d.kids[s.focus].forEach(function (c) {
          var b = L.body[c],
            st = m.gs[c],
            word = d.G[c].word;
          var aria = st.named
            ? d.G[c].name + ", " + st.found + " of " + st.total + " stars charted. Fly in"
            : st.seen
              ? "Unknown " + word + " with " + st.reach + " signals. Fly in"
              : "Uncharted " + word + ". Fly in";
          add(c, X(b.x), Y(b.y), Math.max(60, Math.min(300, b.rr * T.z * 1.7)), aria, function () {
            self.enter(c);
          });
        });
        d.own[s.focus].forEach(function (id) {
          var n = d.N[id];
          if (!m.up[id] && !m.reach[id]) return;
          var p = L.pos[id];
          if (m.up[id])
            add(id, X(p.x), Y(p.y), 56, n.kind + ": " + n.label + ". Show details", function () {
              self.pick(id);
            });
          else
            add(
              id,
              X(p.x),
              Y(p.y),
              56,
              "Unknown " + d.KW[n.k] + " with " + d.deg[id] + " lanes. Chart it",
              function () {
                self.chart(id);
              },
            );
        });
        if (!(g.phone && s.sel && s.open))
          this.outside(s.focus).forEach(function (o) {
            var e = self.ent(L, o.id),
              mkp = self.edgePoint(g, vw, vh, X(e.x), Y(e.y));
            add("to_" + o.id, mkp.x, mkp.y, 52, "Fly to " + self.nameOf(o.id), function () {
              self.flyTo(o.id);
            });
          });
      }
      var fg = s.focus ? d.G[s.focus] : null,
        fs = fg ? m.gs[s.focus] : null,
        place = "Universe",
        crumb = "Knowledge Base",
        backAria = "",
        hint = "";
      if (fg) {
        place = fs.named ? fg.name : "Unknown " + fg.word;
        var pg = fg.parent ? d.G[fg.parent] : null;
        crumb = pg ? "Universe / " + (m.gs[pg.id].named ? pg.name : "Unknown galaxy") : "Universe";
        backAria = "Back to " + (pg ? (m.gs[pg.id].named ? pg.name : "the galaxy") : "the universe");
      }
      if (!fg) {
        var sig = 0;
        d.kids[""].forEach(function (c) {
          if (m.gs[c].seen && !m.gs[c].named) sig++;
        });
        hint =
          s.found.length === d.nodes.length
            ? "Everything is charted. Tap a galaxy to look inside."
            : sig
              ? (sig === 1 ? "One galaxy is" : sig + " galaxies are") + " sending signals. Tap one to fly in."
              : "Tap a galaxy to fly in.";
      } else if (fs.full) hint = "Fully charted. Fly out to see it as one light.";
      else {
        var here = 0;
        d.own[s.focus].forEach(function (id) {
          if (m.reach[id]) here++;
        });
        var below = 0;
        d.kids[s.focus].forEach(function (c) {
          below += m.gs[c].reach;
        });
        hint = here
          ? "Tap a signal to chart it. Its number counts its lanes."
          : below
            ? "A signal comes from the cluster. Tap it to fly in."
            : "No signals here yet. Lanes from other stars lead in.";
      }
      /* a message sits in the top bar when there is room between the title and the counts, so that it covers no star */
      var freeL = Math.max(place.length * 12.6, crumb.length * 8.4) + (fg ? 54 : 0) + 38,
        freeR = vw - 548,
        inHead = !g.phone && freeR - freeL >= s.toast.length * 7.6 + 36;
      var card = {
        color: "#fff",
        kind: "",
        where: "",
        title: "",
        meta: "",
        note: "",
        url: "",
        linkText: "",
        hasMeta: false,
        hasNote: false,
        hasUrl: false,
        open: false,
        shut: true,
        expanded: "false",
        links: [],
      };
      var sn = s.sel ? d.N[s.sel] : null;
      if (sn) {
        var links = d.near[sn.id]
          .map(function (o) {
            var on = d.N[o],
              up = !!m.up[o],
              far = on.g !== sn.g,
              lbl = up ? on.short || on.label : "Unknown " + d.KW[on.k];
            if (far && !up)
              lbl +=
                " · " +
                (on.g
                  ? m.gs[d.chain[o][d.chain[o].length - 1]].named
                    ? d.G[d.chain[o][d.chain[o].length - 1]].name
                    : "unknown galaxy"
                  : "home");
            return {
              id: "go_" + o,
              label: lbl,
              color: d.HEX[on.k],
              line: up ? "solid" : "dashed",
              up: up,
              go: function () {
                self.goNode(o);
              },
            };
          })
          .filter(function (l) {
            return l.up || m.reach[l.id.slice(3)];
          });
        links.sort(function (a, b) {
          return (b.up ? 1 : 0) - (a.up ? 1 : 0);
        });
        var top = sn.g ? d.chain[sn.id][d.chain[sn.id].length - 1] : "";
        card = {
          color: d.HEX[sn.k],
          kind: sn.kind,
          where: top ? " · " + d.G[sn.g].name : " · Home star",
          title: sn.title || sn.label,
          meta: sn.meta || "",
          note: sn.note || "",
          url: sn.url || "",
          linkText: sn.link || "",
          hasMeta: !!sn.meta,
          hasNote: !!sn.note,
          hasUrl: !!sn.url,
          open: s.open,
          shut: !s.open,
          expanded: s.open ? "true" : "false",
          links: links,
        };
      }
      return {
        spots: spots,
        place: place,
        crumb: crumb,
        canBack: !!fg,
        backAria: backAria,
        back: function () {
          var f = self.state.focus;
          if (f) self.setState({ focus: d.G[f].parent, sel: "", open: false, moving: true });
        },
        nStars: s.found.length,
        nLanes: m.lanes,
        nGal: m.done,
        tStars: d.nodes.length,
        tLanes: d.edges.length,
        tGal: d.kids[""].length,
        hint: hint,
        hasToast: !!s.toast,
        toast: s.toast,
        toastCls: "atlas-toast " + (s.toastN % 2 ? "ta" : "tb"),
        toastWrap: g.phone ? "normal" : "nowrap",
        toastTop: inHead ? "17px" : g.phone ? "100px" : "86px",
        toastLeft: (inHead ? Math.round((freeL + freeR) / 2) : Math.round(g.phone ? vw / 2 : g.ox)) + "px",
        hasCard: !!sn,
        card: card,
        toggleCard: function () {
          self.setState({ open: !self.state.open });
        },
        clearSel: function () {
          if (self.state.sel) self.setState({ sel: "", open: false });
        },
        revealAll: function () {
          var rt = self.rt,
            now = performance.now(),
            all = d.nodes.map(function (n) {
              return n.id;
            }),
            k = 0;
          if (rt) {
            all.forEach(function (id) {
              if (!m.up[id]) {
                rt.born[id] = now + 70 * k;
                k++;
              }
            });
            d.groups.forEach(function (gr) {
              if (!m.gs[gr.id].full) rt.done[gr.id] = now + 70 * k + 200;
            });
          }
          var st = self.say("Everything is charted");
          st.found = all;
          st.sel = "";
          st.open = false;
          self.setState(st);
        },
        reset: function () {
          var rt = self.rt;
          if (rt) {
            rt.born = {};
            rt.done = {};
            rt.ping = {};
            rt.ls = {};
          }
          self.setState({ found: ["home"], focus: "", sel: "", open: false, toast: "", moving: !!self.state.focus });
        },
      };
    }

    /* ---------- life cycle ---------- */
    start() {
      var self = this,
        cv = this.cv;
      if (!cv || !cv.getContext) return;
      var mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
      var rt = (this.rt = {
        ctx: cv.getContext("2d"),
        calm: !!(mq && mq.matches),
        hover: "",
        born: {},
        done: {},
        ping: {},
        ls: {},
        gb: {},
        wc: {},
        W: { "": 1 },
        tw: null,
        raf: 0,
        lite: false,
        ft: 0,
        fn: 0,
        last: 0,
        tt: 0,
      });
      this.build();
      rt.tick = function () {
        self.frame();
      };
      this.measure();
      this._pv = { focus: this.state.focus, vw: rt.vw, vh: rt.vh };
      window.addEventListener("resize", function () {
        self.resized();
      });
      if (window.ResizeObserver)
        new ResizeObserver(function () {
          self.resized();
        }).observe(this.el);
      if (window.IntersectionObserver)
        new IntersectionObserver(function (es) {
          rt.away = !es[es.length - 1].isIntersecting;
          if (!rt.away) self.kick();
        }).observe(this.el);
      document.addEventListener("visibilitychange", function () {
        if (!document.hidden) self.kick();
      });
      if (mq && mq.addEventListener)
        mq.addEventListener("change", function () {
          rt.calm = mq.matches;
          self.kick();
        });
      if (document.fonts && document.fonts.load)
        Promise.all(
          ["500", "600"].map(function (w) {
            return document.fonts.load(w + " 12px 'Inter Tight'");
          }),
        ).then(
          function () {
            rt.wc = {};
            self.kick();
          },
          function () {},
        );
      this.kick();
    }
    updated() {
      var s = this.state,
        rt = this.rt;
      if (!rt) return;
      var pv = this._pv || { focus: s.focus, vw: s.vw, vh: s.vh };
      this._pv = { focus: s.focus, vw: s.vw, vh: s.vh };
      if (pv.vw !== s.vw || pv.vh !== s.vh) {
        if (rt.calm) this.frame();
        return;
      }
      var T = this.target(s.focus, s.sel, s.open, rt.vw, rt.vh),
        G0 = rt.goal;
      if (
        !G0 ||
        Math.abs(T.x - G0.x) > 0.01 ||
        Math.abs(T.y - G0.y) > 0.01 ||
        Math.abs(T.z - G0.z) > 1e-4 ||
        Math.abs(T.ox - G0.ox) > 0.5 ||
        Math.abs(T.oy - G0.oy) > 0.5 ||
        pv.focus !== s.focus
      )
        this.fly(T, pv.focus, s.focus);
      rt.goal = T;
      if (s.moving && !rt.tw) this.setState({ moving: false });
      if (rt.calm) this.frame();
    }
    kick() {
      var rt = this.rt;
      if (!rt) return;
      if (rt.calm) {
        this.frame();
        return;
      }
      if (!rt.raf) rt.raf = requestAnimationFrame(rt.tick);
    }
    frame() {
      var rt = this.rt;
      if (!rt || !rt.cam) return;
      rt.raf = 0;
      var now = performance.now();
      this.step(now);
      this.draw(now);
      if (!rt.calm && !document.hidden && !rt.away) rt.raf = requestAnimationFrame(rt.tick);
    }
    measure() {
      var cv = this.cv,
        rt = this.rt;
      if (!cv || !rt) return;
      var w = Math.max(240, Math.round(cv.clientWidth || window.innerWidth)),
        h = Math.max(240, Math.round(cv.clientHeight || window.innerHeight));
      var dpr = Math.min(window.devicePixelRatio || 1, rt.lite ? 1 : 2),
        s = this.state;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      rt.vw = w;
      rt.vh = h;
      rt.dpr = dpr;
      var T = this.target(s.focus, s.sel, s.open, w, h);
      rt.cam = { x: T.x, y: T.y, z: T.z, ox: T.ox, oy: T.oy };
      rt.pcam = { x: T.x, y: T.y, z: T.z };
      rt.zU = T.zu;
      rt.goal = T;
      rt.tw = null;
      rt.L = this.layout(this.geom(w, h, false).portrait);
      rt.W = {};
      rt.W[s.focus] = 1;
      /* the page opens with a short arrival: the view pulls in and the stars stream past */
      var nowT = performance.now();
      if (rt.introT === undefined) rt.introT = nowT + 120;
      if (!rt.calm && !s.focus && s.found.length === 1 && nowT < rt.introT + 2100) {
        var l0 = Math.log(T.z * 0.6),
          l1 = Math.log(T.z),
          ip = Math.max(0, (nowT - rt.introT) / 2100);
        rt.cam.z = Math.exp(l0 + (l1 - l0) * (1 - Math.pow(1 - ip, 3)));
        rt.tw = {
          x0: T.x,
          y0: T.y,
          l0: l0,
          x1: T.x,
          y1: T.y,
          l1: l1,
          ox0: T.ox,
          oy0: T.oy,
          ox1: T.ox,
          oy1: T.oy,
          t0: rt.introT,
          dur: 2100,
          dip: 0,
          from: "",
          to: "",
          out: true,
        };
      }
      if (w !== s.vw || h !== s.vh) this.setState({ vw: w, vh: h, moving: false });
      else if (rt.calm) this.frame();
    }
    fly(T, from, to) {
      var rt = this.rt,
        c = rt.cam,
        d = this.data(),
        lvl = from !== to,
        dur = lvl ? 1150 : 460,
        dip = 0;
      if (lvl && from && to && !d.anc[from + ">" + to] && !d.anc[to + ">" + from]) {
        var dist = Math.sqrt((T.x - c.x) * (T.x - c.x) + (T.y - c.y) * (T.y - c.y)),
          za = Math.sqrt(c.z * T.z);
        dip = Math.max(
          0,
          Math.min(Math.log(za / (rt.zU * 0.92)), Math.log(Math.max(1, (dist * za) / (0.55 * Math.min(rt.vw, rt.vh))))),
        );
        dur = 1550;
      }
      if (rt.calm) {
        rt.cam = { x: T.x, y: T.y, z: T.z, ox: T.ox, oy: T.oy };
        rt.tw = null;
        rt.W = {};
        rt.W[to] = 1;
        return;
      }
      rt.tw = {
        x0: c.x,
        y0: c.y,
        l0: Math.log(c.z),
        x1: T.x,
        y1: T.y,
        l1: Math.log(T.z),
        ox0: c.ox,
        oy0: c.oy,
        ox1: T.ox,
        oy1: T.oy,
        t0: performance.now(),
        dur: dur,
        dip: dip,
        from: from,
        to: to,
      };
    }
    step(now) {
      var rt = this.rt,
        tw = rt.tw;
      rt.pcam.x = rt.cam.x;
      rt.pcam.y = rt.cam.y;
      rt.pcam.z = rt.cam.z;
      if (!tw) return;
      var p = Math.min(1, Math.max(0, (now - tw.t0) / tw.dur)),
        e = tw.out ? 1 - Math.pow(1 - p, 3) : p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      rt.cam.x = tw.x0 + (tw.x1 - tw.x0) * e;
      rt.cam.y = tw.y0 + (tw.y1 - tw.y0) * e;
      rt.cam.ox = tw.ox0 + (tw.ox1 - tw.ox0) * e;
      rt.cam.oy = tw.oy0 + (tw.oy1 - tw.oy0) * e;
      rt.cam.z = Math.exp(tw.l0 + (tw.l1 - tw.l0) * e - tw.dip * Math.sin(Math.PI * e));
      if (tw.from !== tw.to) {
        var k = e * e * (3 - 2 * e);
        rt.W = {};
        rt.W[tw.from] = 1 - k;
        rt.W[tw.to] = k;
      }
      if (p >= 1) {
        rt.tw = null;
        rt.W = {};
        rt.W[tw.to] = 1;
        if (this.state.moving) this.setState({ moving: false });
      }
    }

    /* ---------- the sky is built once ---------- */
    rng(seed) {
      var a = seed >>> 0;
      return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        var t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    /* the quiet look: a colour is mixed toward pale starlight, so that a tint stays a hint */
    tone(rgb, keep) {
      var light = [226, 232, 250],
        k = keep === undefined ? 0.3 : keep;
      return rgb
        .split(",")
        .map(function (v, i) {
          return Math.round(light[i] + (v - light[i]) * k);
        })
        .join(",");
    }
    build() {
      var rt = this.rt,
        me = this,
        rnd = this.rng(20270102),
        i;
      var disc = function (stops) {
        var c = document.createElement("canvas");
        c.width = c.height = 64;
        var g = c.getContext("2d"),
          gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        stops.forEach(function (s) {
          gr.addColorStop(s[0], s[1]);
        });
        g.fillStyle = gr;
        g.fillRect(0, 0, 64, 64);
        return c;
      };
      var glow = function (rgb, hot) {
        return disc([
          [0, "rgba(" + (hot ? "255,255,255" : rgb) + ",1)"],
          [0.1, "rgba(" + (hot ? "255,255,255" : rgb) + ",0.92)"],
          [0.22, "rgba(" + rgb + ",0.55)"],
          [0.45, "rgba(" + rgb + ",0.16)"],
          [0.72, "rgba(" + rgb + ",0.04)"],
          [1, "rgba(" + rgb + ",0)"],
        ]);
      };
      var soft = function (rgb) {
        return disc([
          [0, "rgba(" + rgb + ",0.28)"],
          [0.35, "rgba(" + rgb + ",0.14)"],
          [0.7, "rgba(" + rgb + ",0.04)"],
          [1, "rgba(" + rgb + ",0)"],
        ]);
      };
      var TINT = [
        "255,255,255",
        "170,205,255",
        "120,225,255",
        "255,140,190",
        "255,214,140",
        "255,160,95",
        "190,150,255",
        "255,95,125",
        "110,240,220",
        "90,140,255",
        "225,120,255",
        "150,255,200",
        "40,90,255",
        "255,70,200",
      ];
      TINT = TINT.map(function (c, i) {
        return i ? me.tone(c) : c;
      });
      rt.SPR = TINT.map(function (c) {
        return glow(c, false);
      });
      rt.SOFT = TINT.map(function (c) {
        return soft(c);
      });
      rt.DARK = disc([
        [0, "rgba(0,0,0,0.95)"],
        [0.45, "rgba(0,0,0,0.5)"],
        [1, "rgba(0,0,0,0)"],
      ]);
      var gc = document.createElement("canvas");
      gc.width = gc.height = 128;
      var gg = gc.getContext("2d"),
        gi = gg.createImageData(128, 128);
      for (i = 0; i < 128 * 128; i++) {
        var gv = rnd() < 0.5 ? 0 : 255;
        gi.data[i * 4] = gi.data[i * 4 + 1] = gi.data[i * 4 + 2] = gv;
        gi.data[i * 4 + 3] = rnd() * 11;
      }
      gg.putImageData(gi, 0, 0);
      rt.grain = rt.ctx.createPattern(gc, "repeat");
      rt.KS = {
        q: glow(me.tone("255,232,190", 0.8), true),
        person: glow(me.tone("120,185,255", 0.6), true),
        src: glow(me.tone("255,196,100", 0.6), true),
        con: glow(me.tone("110,240,190", 0.6), true),
        mine: glow(me.tone("255,90,130", 0.62), true),
      };
      rt.HOT = glow("255,255,255", true);
      var spike = function (horizontal) {
        var c = document.createElement("canvas");
        c.width = horizontal ? 128 : 8;
        c.height = horizontal ? 8 : 128;
        var g = c.getContext("2d"),
          gr = horizontal ? g.createLinearGradient(0, 0, 128, 0) : g.createLinearGradient(0, 0, 0, 128);
        gr.addColorStop(0, "rgba(255,255,255,0)");
        gr.addColorStop(0.5, "rgba(255,255,255,1)");
        gr.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = gr;
        g.globalAlpha = 0.28;
        if (horizontal) g.fillRect(0, 1, 128, 6);
        else g.fillRect(1, 0, 6, 128);
        g.globalAlpha = 1;
        if (horizontal) g.fillRect(0, 3, 128, 2);
        else g.fillRect(3, 0, 2, 128);
        return c;
      };
      rt.SPH = spike(true);
      rt.SPV = spike(false);
      rt.neb = this.nebula(rnd);
      var nFar = 460,
        n = 1160,
        B = {
          nFar: nFar,
          n: n,
          u: new Float32Array(n),
          v: new Float32Array(n),
          w: new Float32Array(n),
          s: new Float32Array(n),
          a: new Float32Array(n),
          sp: new Float32Array(n),
          ph: new Float32Array(n),
          tw: new Uint8Array(n),
          c: new Uint8Array(n),
        };
      for (i = 0; i < n; i++) {
        B.u[i] = rnd();
        B.v[i] = rnd();
        B.w[i] = rnd();
        B.sp[i] = 0.6 + rnd() * 2.4;
        B.ph[i] = rnd() * 6.283;
        B.tw[i] = rnd() < 0.3 ? 1 : 0;
        var pick = rnd();
        if (i < nFar) {
          B.s[i] = 0.7 + rnd() * 0.9;
          var q = rnd();
          B.a[i] = 0.14 + q * q * 0.62;
          B.c[i] = pick < 0.12 ? 1 : pick < 0.2 ? 4 : pick < 0.24 ? 3 : 0;
        } else {
          B.s[i] = 0.8 + rnd() * 1.1;
          B.a[i] = 0.35 + rnd() * 0.6;
          B.c[i] = pick < 0.05 ? 1 : pick < 0.09 ? 4 : pick < 0.115 ? 2 : pick < 0.13 ? 3 : 0;
        }
      }
      rt.bg = B;
      rt.FAR = ["#e6ecff", "#cbdcfb", "", "#ecd5e4", "#efe6d4"];
      /* each galaxy is painted once as a picture, and a few hundred live stars twinkle on top of it */
      var phone = Math.min(window.innerWidth || 1280, window.innerHeight || 800) < 500,
        S = phone ? 512 : 1024,
        N = phone ? 4200 : 7000;
      rt.gal = {
        g_ai: {
          img: this.paintSpiral(rnd, S, {
            arms: 3,
            wind: 2.5,
            n: N,
            arm: [1, 9, 2, 9, 0, 2],
            gas: [9, 2, 9, 12],
            disc: [1, 0, 4],
            knot: 3,
            haze: "60,110,255",
          }),
          dust: this.spiral(rnd, 760, 3, 2.5, [1, 2, 0, 1, 9], 3, [4, 0], 1),
          halo: 9,
          dir: 1,
        },
        g_ci: {
          img: this.paintSpiral(rnd, S, {
            arms: 2,
            wind: 3.4,
            bar: true,
            n: N,
            arm: [6, 10, 3, 10, 0, 6],
            gas: [10, 6, 13, 10],
            disc: [6, 0, 4],
            knot: 2,
            haze: "170,70,255",
          }),
          dust: this.spiral(rnd, 700, 2, 3.4, [6, 10, 0, 3, 6], 2, [4, 0, 5], 6),
          halo: 10,
          dir: -1,
        },
        g_vds: { img: this.paintRing(rnd, S, phone ? 3200 : 5200), dust: this.ring(rnd, 620), halo: 8, dir: 1 },
        g_u: {
          img: this.paintBall(rnd, phone ? 448 : 768, phone ? 2200 : 3400),
          dust: this.ball(rnd, 200),
          halo: 4,
          dir: 1,
        },
      };
      /* the other clusters share two pictures of a ball of stars, each with live stars of its own */
      var self = this,
        gal = rt.gal,
        ballA = gal.g_u.img,
        ballB = this.paintBall(rnd, phone ? 448 : 640, phone ? 2000 : 3000);
      var knot = function (img, n) {
        return { img: img, dust: self.ball(rnd, n), halo: 4, dir: 1 };
      };
      gal.g_ex = knot(ballB, 150);
      gal.g_rs = knot(ballA, 130);
      gal.g_cov = knot(ballB, 110);
      gal.g_sp = knot(ballA, 110);
      gal.g_pd = knot(ballB, 110);
      gal.g_hai = knot(ballB, 150);
      gal.g_net = {
        img: this.paintSpiral(rnd, S, {
          arms: 4,
          wind: 1.7,
          n: N,
          arm: [5, 4, 7, 5, 0, 4],
          gas: [5, 7, 4, 5],
          disc: [5, 0, 4],
          knot: 7,
          haze: "255,120,60",
        }),
        dust: this.spiral(rnd, 680, 4, 1.7, [5, 4, 0, 5, 7], 7, [4, 0], 5),
        halo: 5,
        dir: -1,
      };
      gal.g_et = { img: this.paintLens(rnd, S, phone ? 3600 : 6000), dust: this.lens(rnd, 560), halo: 6, dir: 0 };
      gal.g_out = {
        img: this.paintIrr(rnd, phone ? 384 : 512, phone ? 1500 : 2400),
        dust: this.irr(rnd, 240),
        halo: 11,
        dir: -1,
      };
      /* a galaxy or cluster added to the data later has no picture of its own yet, so it borrows one */
      this.data().groups.forEach(function (g) {
        if (!gal[g.id])
          gal[g.id] = g.parent
            ? knot(ballA, 120)
            : {
                img: gal.g_ai.img,
                dust: self.spiral(rnd, 600, 3, 2.5, [1, 2, 0, 1, 9], 3, [4, 0], 1),
                halo: 9,
                dir: 1,
              };
      });
    }
    /* painters for the galaxy pictures: black is empty space, light adds up */
    paint(S, fn) {
      var c = document.createElement("canvas");
      c.width = c.height = S;
      var g = c.getContext("2d");
      g.fillStyle = "#000";
      g.fillRect(0, 0, S, S);
      g.globalCompositeOperation = "lighter";
      fn(g, S / 2, S * 0.47);
      return c;
    }
    rad(g, C, r, rgb, stops) {
      var gr = g.createRadialGradient(C, C, 0, C, C, r);
      /* a haze, which is faint at its centre, is drawn fainter still; a core keeps its light */
      var me = this,
        k = stops[0][1] < 0.6 ? 0.55 : 1;
      stops.forEach(function (s) {
        gr.addColorStop(s[0], "rgba(" + me.tone(s[2] || rgb, 0.4) + "," + s[1] * k + ")");
      });
      g.globalAlpha = 1;
      g.fillStyle = gr;
      g.fillRect(C - r, C - r, 2 * r, 2 * r);
    }
    dot(g, img, x, y, d, a) {
      g.globalAlpha = a > 1 ? 1 : a;
      g.drawImage(img, x - d / 2, y - d / 2, d, d);
    }
    paintSpiral(rnd, S, o) {
      var self = this,
        rt = this.rt,
        TAU = 6.2832,
        K = S / 704;
      return this.paint(S, function (g, C, R) {
        var i,
          t,
          r,
          th,
          x,
          y,
          pick = function (arr) {
            return arr[(rnd() * arr.length) | 0];
          };
        var arm = function (k, rr) {
          return (k * TAU) / o.arms + o.wind * Math.log(1 + 2.6 * rr);
        };
        self.rad(g, C, R * 1.04, o.haze, [
          [0, 0.3],
          [0.3, 0.16],
          [0.7, 0.05],
          [1, 0],
        ]);
        for (i = 0; i < 320; i++) {
          t = Math.pow(rnd(), 0.75);
          r = 0.1 + 0.84 * t;
          th = arm(i % o.arms, r) + self.gs(rnd) * 0.13;
          self.dot(
            g,
            rt.SOFT[pick(o.gas)],
            C + R * r * Math.cos(th),
            C + R * r * Math.sin(th),
            R * (0.1 + 0.17 * rnd()) * (0.7 + 0.5 * t),
            0.08 + 0.09 * rnd(),
          );
        }
        for (i = 0; i < o.n; i++) {
          t = Math.pow(rnd(), 0.72);
          r = 0.07 + 0.93 * t;
          th = arm(i % o.arms, r) + self.gs(rnd) * (0.09 + 0.2 * r);
          self.dot(
            g,
            rt.SPR[pick(o.arm)],
            C + R * r * Math.cos(th),
            C + R * r * Math.sin(th),
            (1.4 + rnd() * rnd() * 4.4) * K,
            (0.3 + 0.6 * rnd()) * (1 - 0.45 * t),
          );
        }
        for (i = 0; i < o.n * 0.3; i++) {
          t = Math.pow(rnd(), 0.8);
          r = 0.08 + 0.88 * t;
          th = arm(i % o.arms, r) + self.gs(rnd) * (0.03 + 0.05 * r);
          self.dot(
            g,
            rt.SPR[rnd() < 0.3 ? 0 : pick(o.arm)],
            C + R * r * Math.cos(th),
            C + R * r * Math.sin(th),
            (1.5 + rnd() * 2.6) * K,
            (0.4 + 0.5 * rnd()) * (1 - 0.35 * t),
          );
        }
        for (i = 0; i < o.n * 0.3; i++) {
          r = Math.sqrt(rnd());
          th = rnd() * TAU;
          self.dot(
            g,
            rt.SPR[pick(o.disc)],
            C + R * r * Math.cos(th),
            C + R * r * Math.sin(th),
            (1.5 + rnd() * 2.2) * K,
            0.08 + 0.18 * rnd(),
          );
        }
        g.globalCompositeOperation = "source-over";
        for (i = 0; i < 170; i++) {
          r = 0.14 + 0.7 * rnd();
          th = arm(i % o.arms, r) - 0.24 - 0.12 * rnd();
          self.dot(
            g,
            rt.DARK,
            C + R * r * Math.cos(th),
            C + R * r * Math.sin(th),
            R * (0.05 + 0.08 * rnd()),
            0.1 + 0.14 * rnd(),
          );
        }
        g.globalCompositeOperation = "lighter";
        for (i = 0; i < 38; i++) {
          r = 0.2 + 0.7 * rnd();
          th = arm(i % o.arms, r) + self.gs(rnd) * 0.05;
          x = C + R * r * Math.cos(th);
          y = C + R * r * Math.sin(th);
          t = (7 + rnd() * 8) * K;
          self.dot(g, rt.SPR[o.knot], x, y, t, 0.6 + 0.3 * rnd());
          self.dot(g, rt.SPR[0], x, y, t * 0.4, 0.9);
        }
        if (o.bar) {
          var ba = o.wind * Math.log(1.26),
            ca = Math.cos(ba),
            sa = Math.sin(ba);
          for (i = 0; i < 800; i++) {
            x = self.gs(rnd) * 0.15 * R;
            y = self.gs(rnd) * 0.04 * R;
            self.dot(
              g,
              rt.SPR[pick([4, 0, 4, 5])],
              C + x * ca - y * sa,
              C + x * sa + y * ca,
              (1.7 + rnd() * 3.2) * K,
              0.2 + 0.4 * rnd(),
            );
          }
        }
        self.rad(g, C, R * 0.52, "255,176,104", [
          [0, 1, "255,248,232"],
          [0.06, 0.95, "255,236,190"],
          [0.16, 0.6, "255,204,128"],
          [0.34, 0.22],
          [0.6, 0.06, o.haze],
          [1, 0, o.haze],
        ]);
        self.dot(g, rt.SPR[0], C, C, R * 0.24, 1);
      });
    }
    paintRing(rnd, S, n) {
      var self = this,
        rt = this.rt,
        TAU = 6.2832,
        K = S / 704;
      return this.paint(S, function (g, C, R) {
        var i,
          r,
          th,
          x,
          y,
          t,
          pick = function (arr) {
            return arr[(rnd() * arr.length) | 0];
          };
        self.rad(g, C, R * 1.05, "70,215,205", [
          [0, 0.1],
          [0.45, 0.07],
          [0.68, 0.16],
          [0.88, 0.05],
          [1, 0],
        ]);
        for (i = 0; i < 230; i++) {
          th = rnd() * TAU;
          th += 0.22 * Math.sin(3 * th);
          r = 0.7 + self.gs(rnd) * 0.05;
          self.dot(
            g,
            rt.SOFT[pick([8, 2, 9, 8, 11])],
            C + R * r * Math.cos(th),
            C + R * r * Math.sin(th),
            R * (0.13 + 0.17 * rnd()),
            0.08 + 0.08 * rnd(),
          );
        }
        for (i = 0; i < n; i++) {
          th = rnd() * TAU;
          th += 0.22 * Math.sin(3 * th);
          r = 0.7 + self.gs(rnd) * 0.055 + 0.025 * Math.sin(2 * th + 1);
          self.dot(
            g,
            rt.SPR[pick([8, 2, 1, 0, 8, 11])],
            C + R * r * Math.cos(th),
            C + R * r * Math.sin(th),
            (1.5 + rnd() * rnd() * 4.2) * K,
            0.22 + 0.58 * rnd(),
          );
        }
        for (i = 0; i < n * 0.2; i++) {
          th = rnd() * TAU;
          r = 0.76 + Math.abs(self.gs(rnd)) * 0.12;
          self.dot(
            g,
            rt.SPR[pick([9, 1, 8])],
            C + R * r * Math.cos(th),
            C + R * r * Math.sin(th),
            (1.5 + rnd() * 2.2) * K,
            0.08 + 0.2 * rnd(),
          );
        }
        for (i = 0; i < n * 0.16; i++) {
          th = rnd() * TAU;
          r = 0.1 + 0.5 * rnd();
          self.dot(
            g,
            rt.SPR[pick([4, 5, 0])],
            C + R * r * Math.cos(th),
            C + R * r * Math.sin(th),
            (1.5 + rnd() * 2.2) * K,
            0.07 + 0.15 * rnd(),
          );
        }
        g.globalCompositeOperation = "source-over";
        for (i = 0; i < 60; i++) {
          th = rnd() * TAU;
          r = 0.63 + 0.04 * rnd();
          self.dot(
            g,
            rt.DARK,
            C + R * r * Math.cos(th),
            C + R * r * Math.sin(th),
            R * (0.04 + 0.06 * rnd()),
            0.08 + 0.12 * rnd(),
          );
        }
        g.globalCompositeOperation = "lighter";
        for (i = 0; i < 30; i++) {
          th = rnd() * TAU;
          th += 0.22 * Math.sin(3 * th);
          r = 0.7 + self.gs(rnd) * 0.035;
          x = C + R * r * Math.cos(th);
          y = C + R * r * Math.sin(th);
          t = (7 + rnd() * 8) * K;
          self.dot(g, rt.SPR[i % 3 ? 3 : 0], x, y, t, 0.6 + 0.3 * rnd());
          self.dot(g, rt.SPR[0], x, y, t * 0.4, 0.9);
        }
        self.rad(g, C, R * 0.4, "255,190,110", [
          [0, 1, "255,246,226"],
          [0.1, 0.9, "255,224,160"],
          [0.3, 0.38],
          [0.6, 0.08, "255,170,110"],
          [1, 0, "255,170,110"],
        ]);
        self.dot(g, rt.SPR[0], C, C, R * 0.18, 1);
      });
    }
    paintBall(rnd, S, n) {
      var self = this,
        rt = this.rt,
        TAU = 6.2832,
        K = S / 384;
      return this.paint(S, function (g, C, R) {
        var i,
          r,
          th,
          pick = function (arr) {
            return arr[(rnd() * arr.length) | 0];
          };
        self.rad(g, C, R, "255,200,130", [
          [0, 0.55],
          [0.3, 0.22],
          [0.7, 0.05],
          [1, 0],
        ]);
        for (i = 0; i < n; i++) {
          r = Math.min(1, Math.abs(self.gs(rnd)) * 0.3);
          th = rnd() * TAU;
          self.dot(
            g,
            rt.SPR[pick([4, 0, 5, 4, 1, 0])],
            C + R * r * Math.cos(th),
            C + R * r * Math.sin(th),
            (1.5 + rnd() * rnd() * 4.2) * K,
            (0.25 + 0.6 * rnd()) * (1 - 0.5 * r),
          );
        }
        self.dot(g, rt.SPR[0], C, C, R * 0.34, 0.9);
      });
    }
    /* a pale lens of old stars with a dark lane across it */
    paintLens(rnd, S, n) {
      var self = this,
        rt = this.rt,
        TAU = 6.2832,
        K = S / 704;
      return this.paint(S, function (g, C, R) {
        var i,
          x,
          y,
          r,
          th,
          pick = function (arr) {
            return arr[(rnd() * arr.length) | 0];
          };
        self.rad(g, C, R * 1.02, "178,160,255", [
          [0, 0.42],
          [0.22, 0.24],
          [0.55, 0.08],
          [1, 0],
        ]);
        for (i = 0; i < n; i++) {
          x = self.gs(rnd) * 0.34;
          y = self.gs(rnd) * 0.2;
          r = Math.sqrt(x * x + y * y);
          if (r > 1) continue;
          self.dot(
            g,
            rt.SPR[pick([0, 1, 6, 0, 1, 4])],
            C + R * x,
            C + R * y,
            (1.5 + rnd() * rnd() * 4.2) * K,
            (0.24 + 0.56 * rnd()) * (1 - 0.45 * r),
          );
        }
        for (i = 0; i < n * 0.25; i++) {
          r = Math.sqrt(rnd()) * 0.98;
          th = rnd() * TAU;
          self.dot(
            g,
            rt.SPR[pick([1, 6, 0])],
            C + R * r * Math.cos(th),
            C + R * r * Math.sin(th) * 0.7,
            (1.5 + rnd() * 2.2) * K,
            0.07 + 0.15 * rnd(),
          );
        }
        g.globalCompositeOperation = "source-over";
        for (i = 0; i < 150; i++) {
          x = (rnd() * 2 - 1) * 0.66;
          y = 0.045 + 0.05 * x * x + self.gs(rnd) * 0.012;
          self.dot(g, rt.DARK, C + R * x, C + R * y, R * (0.045 + 0.05 * rnd()), 0.1 + 0.13 * rnd());
        }
        g.globalCompositeOperation = "lighter";
        self.rad(g, C, R * 0.5, "214,200,255", [
          [0, 1, "255,250,240"],
          [0.07, 0.92, "246,236,255"],
          [0.2, 0.5],
          [0.42, 0.14],
          [1, 0],
        ]);
        self.dot(g, rt.SPR[0], C, C, R * 0.2, 1);
      });
    }
    /* a small ragged galaxy made of a few clumps */
    irrB() {
      return [
        [0, 0, 0.3, 1],
        [0.34, -0.2, 0.2, 0.7],
        [-0.36, 0.14, 0.22, 0.75],
        [0.1, 0.38, 0.16, 0.5],
        [-0.16, -0.4, 0.14, 0.45],
      ];
    }
    paintIrr(rnd, S, n) {
      var self = this,
        rt = this.rt,
        K = S / 384,
        B = this.irrB();
      return this.paint(S, function (g, C, R) {
        var i,
          k,
          c,
          pick = function (arr) {
            return arr[(rnd() * arr.length) | 0];
          };
        self.rad(g, C, R, "110,240,200", [
          [0, 0.34],
          [0.35, 0.16],
          [0.75, 0.04],
          [1, 0],
        ]);
        for (k = 0; k < B.length; k++) {
          c = B[k];
          self.dot(g, rt.SOFT[k % 2 ? 2 : 11], C + R * c[0], C + R * c[1], R * c[2] * 2.6, 0.5 * c[3]);
        }
        for (i = 0; i < n; i++) {
          c = B[(rnd() * rnd() * B.length) | 0];
          self.dot(
            g,
            rt.SPR[pick([11, 8, 2, 0, 11, 4])],
            C + R * (c[0] + self.gs(rnd) * c[2] * 0.62),
            C + R * (c[1] + self.gs(rnd) * c[2] * 0.62),
            (1.5 + rnd() * rnd() * 4.2) * K,
            0.25 + 0.6 * rnd(),
          );
        }
        for (k = 0; k < B.length; k++) {
          c = B[k];
          self.dot(g, rt.SPR[0], C + R * c[0], C + R * c[1], R * c[2] * 0.5, 0.75 * c[3]);
        }
      });
    }
    nebula(rnd) {
      var N = 384,
        c = document.createElement("canvas");
      c.width = c.height = N;
      var g = c.getContext("2d"),
        im = g.createImageData(N, N),
        px = im.data,
        P = new Uint8Array(512),
        lat = new Float32Array(256),
        i,
        j,
        t;
      for (i = 0; i < 256; i++) {
        P[i] = i;
        lat[i] = rnd();
      }
      for (i = 255; i > 0; i--) {
        j = (rnd() * (i + 1)) | 0;
        t = P[i];
        P[i] = P[j];
        P[j] = t;
      }
      for (i = 0; i < 256; i++) P[i + 256] = P[i];
      var vn = function (x, y) {
        var xi = Math.floor(x),
          yi = Math.floor(y),
          xf = x - xi,
          yf = y - yi,
          u = xf * xf * (3 - 2 * xf),
          v = yf * yf * (3 - 2 * yf);
        var x0 = xi & 255,
          x1 = (xi + 1) & 255,
          y0 = yi & 255,
          y1 = (yi + 1) & 255;
        var a = lat[P[P[x0] + y0]],
          b = lat[P[P[x1] + y0]],
          c2 = lat[P[P[x0] + y1]],
          d2 = lat[P[P[x1] + y1]];
        return a + (b - a) * u + (c2 - a) * v + (a - b - c2 + d2) * u * v;
      };
      var fbm = function (x, y, oct) {
        var s = 0,
          a = 0.5,
          f = 1,
          tot = 0;
        for (var o = 0; o < oct; o++) {
          s += a * vn(x * f, y * f);
          tot += a;
          f *= 2.03;
          a *= 0.5;
        }
        return s / tot;
      };
      var sm = function (a, b, x) {
        var k = (x - a) / (b - a);
        k = k < 0 ? 0 : k > 1 ? 1 : k;
        return k * k * (3 - 2 * k);
      };
      /* colours along the hue field, all kept close to one dusky blue */
      var RAMP = [
          [0.34, 34, 72, 105],
          [0.44, 39, 58, 122],
          [0.52, 60, 55, 124],
          [0.6, 82, 52, 107],
          [0.72, 90, 66, 88],
        ],
        BASE = [4, 5, 13];
      var ramp = function (h, k) {
        if (h <= RAMP[0][0]) return RAMP[0][k + 1];
        for (var q = 1; q < RAMP.length; q++)
          if (h <= RAMP[q][0]) {
            var f = sm(RAMP[q - 1][0], RAMP[q][0], h);
            return RAMP[q - 1][k + 1] + (RAMP[q][k + 1] - RAMP[q - 1][k + 1]) * f;
          }
        return RAMP[RAMP.length - 1][k + 1];
      };
      for (var y = 0; y < N; y++)
        for (var x = 0; x < N; x++) {
          var u = x / N,
            v = y / N,
            wx = fbm(u * 1.8 + 11.3, v * 1.8 + 4.7, 2),
            wy = fbm(u * 1.8 + 3.1, v * 1.8 + 27.9, 2);
          var n = fbm(u * 2.5 + 2.3 * wx, v * 2.5 + 2.3 * wy, 5),
            rg = fbm(u * 4.4 + 1.7 * wy + 7.7, v * 4.4 + 1.7 * wx + 2.2, 3),
            h = fbm(u * 1.2 + 31.7 + 0.7 * wy, v * 1.2 + 8.4 + 0.7 * wx, 2);
          rg = 1 - Math.abs(2 * rg - 1);
          /* a river of light that crosses the sky from the lower left to the upper right */
          var across = (u - 0.5) * 0.53 + (v - 0.5) * 0.85 + 0.2 * (wx - 0.5),
            band = Math.exp((-across * across) / 0.034);
          var den = sm(0.45, 0.8, n) * (0.22 + 0.78 * band),
            fil = sm(0.8, 0.98, rg) * sm(0.36, 0.62, n) * (0.25 + 0.75 * band);
          var hot = sm(0.66, 0.9, n) * band,
            rx = u - 0.5,
            ry = v - 0.5,
            lift = Math.max(0, 1 - (rx * rx + ry * ry) * 3.4),
            o = (y * N + x) * 4;
          for (var k = 0; k < 3; k++) {
            var col = ramp(h, k);
            px[o + k] = Math.max(
              0,
              Math.min(
                255,
                BASE[k] +
                  [3, 4, 10][k] * lift +
                  [5, 6, 10][k] * band +
                  col * (den * 0.3 + fil * 0.14) +
                  [255, 214, 190][k] * hot * 0.04,
              ),
            );
          }
          px[o + 3] = 255;
        }
      g.putImageData(im, 0, 0);
      return c;
    }
    gs(rnd) {
      return (rnd() + rnd() + rnd() + rnd() - 2) * 1.732;
    }
    cloud(n) {
      return {
        n: n,
        r: new Float32Array(n),
        th: new Float32Array(n),
        b: new Float32Array(n),
        s: new Float32Array(n),
        c: new Uint8Array(n),
      };
    }
    spiral(rnd, n, arms, wind, armT, knotT, coreT, discT) {
      var D = this.cloud(n),
        TAU = 6.2832,
        i,
        q,
        r,
        th,
        t;
      for (i = 0; i < n; i++) {
        q = rnd();
        if (q < 0.2) {
          r = Math.abs(this.gs(rnd)) * 0.085;
          th = rnd() * TAU;
          D.c[i] = coreT[(rnd() * coreT.length) | 0];
          D.b[i] = 0.5 + rnd() * 0.5;
          D.s[i] = 0.8 + rnd() * 0.9;
        } else if (q < 0.86) {
          t = Math.pow(rnd(), 0.8);
          r = 0.09 + 0.9 * t;
          th = ((i % arms) * TAU) / arms + wind * Math.log(1 + 2.6 * r) + this.gs(rnd) * (0.12 + 0.09 * r);
          var knot = rnd() < 0.07;
          D.c[i] = knot ? knotT : armT[(rnd() * armT.length) | 0];
          D.b[i] = knot ? 0.85 : (0.26 + rnd() * 0.5) * (1 - 0.5 * t);
          D.s[i] = knot ? 1.7 + rnd() * 0.9 : 0.7 + rnd();
        } else {
          r = Math.sqrt(rnd()) * 1.02;
          th = rnd() * TAU;
          D.c[i] = discT;
          D.b[i] = 0.08 + rnd() * 0.16;
          D.s[i] = 0.7 + rnd();
        }
        D.r[i] = r;
        D.th[i] = th;
      }
      return D;
    }
    ring(rnd, n) {
      var D = this.cloud(n),
        TAU = 6.2832,
        i,
        q,
        r,
        th,
        tints = [8, 2, 1, 0, 8, 11];
      for (i = 0; i < n; i++) {
        q = rnd();
        th = rnd() * TAU;
        if (q < 0.2) {
          r = Math.abs(this.gs(rnd)) * 0.1;
          D.c[i] = [4, 5, 0][(rnd() * 3) | 0];
          D.b[i] = 0.5 + rnd() * 0.5;
          D.s[i] = 0.8 + rnd() * 0.9;
        } else if (q < 0.74) {
          th += 0.22 * Math.sin(3 * th);
          r = 0.7 + this.gs(rnd) * 0.05 + 0.025 * Math.sin(2 * th + 1);
          var knot = rnd() < 0.08;
          D.c[i] = knot ? 0 : tints[(rnd() * tints.length) | 0];
          D.b[i] = knot ? 0.9 : 0.32 + rnd() * 0.5;
          D.s[i] = knot ? 1.6 + rnd() * 0.8 : 0.8 + rnd();
        } else if (q < 0.86) {
          r = 0.16 + rnd() * 0.44;
          D.c[i] = rnd() < 0.5 ? 4 : 5;
          D.b[i] = 0.1 + rnd() * 0.16;
          D.s[i] = 0.7 + rnd() * 0.8;
        } else {
          r = Math.sqrt(rnd()) * 1.05;
          D.c[i] = rnd() < 0.6 ? 8 : 1;
          D.b[i] = 0.07 + rnd() * 0.13;
          D.s[i] = 0.7 + rnd();
        }
        D.r[i] = r;
        D.th[i] = th;
      }
      return D;
    }
    ball(rnd, n) {
      var D = this.cloud(n),
        i,
        r,
        T = [4, 5, 0, 0, 1, 4];
      for (i = 0; i < n; i++) {
        r = Math.min(1.1, Math.abs(this.gs(rnd)) * 0.42);
        D.r[i] = r;
        D.th[i] = rnd() * 6.2832;
        D.c[i] = T[(rnd() * T.length) | 0];
        D.b[i] = (0.35 + rnd() * 0.55) * (1 - 0.45 * r);
        D.s[i] = 0.7 + rnd() * 0.9;
      }
      return D;
    }
    lens(rnd, n) {
      var D = this.cloud(n),
        i,
        x,
        y,
        T = [0, 1, 6, 0, 1, 4];
      for (i = 0; i < n; i++) {
        x = this.gs(rnd) * 0.36;
        y = this.gs(rnd) * 0.2;
        D.r[i] = Math.min(1.05, Math.sqrt(x * x + y * y));
        D.th[i] = Math.atan2(y, x);
        D.c[i] = T[(rnd() * T.length) | 0];
        D.b[i] = (0.3 + rnd() * 0.5) * (1 - 0.4 * D.r[i]);
        D.s[i] = 0.7 + rnd() * 0.9;
      }
      return D;
    }
    irr(rnd, n) {
      var D = this.cloud(n),
        B = this.irrB(),
        T = [11, 8, 2, 0, 11, 4],
        i,
        c,
        x,
        y;
      for (i = 0; i < n; i++) {
        c = B[(rnd() * rnd() * B.length) | 0];
        x = c[0] + this.gs(rnd) * c[2] * 0.62;
        y = c[1] + this.gs(rnd) * c[2] * 0.62;
        D.r[i] = Math.min(1.1, Math.sqrt(x * x + y * y));
        D.th[i] = Math.atan2(y, x);
        D.c[i] = T[(rnd() * T.length) | 0];
        D.b[i] = 0.3 + rnd() * 0.55;
        D.s[i] = 0.7 + rnd() * 0.9;
      }
      return D;
    }
    wrap(ctx, text, maxW, font) {
      var rt = this.rt,
        k = font + "|" + maxW + "|" + text,
        c = rt.wc[k];
      if (c) return c;
      ctx.font = font;
      var words = text.split(" "),
        lines = [],
        cur = "",
        i,
        t;
      for (i = 0; i < words.length; i++) {
        t = cur ? cur + " " + words[i] : words[i];
        if (!cur || ctx.measureText(t).width <= maxW) cur = t;
        else {
          lines.push(cur);
          cur = words[i];
        }
      }
      if (cur) lines.push(cur);
      rt.wc[k] = lines;
      return lines;
    }

    /* ---------- one frame ---------- */
    draw(now) {
      var rt = this.rt,
        ctx = rt.ctx,
        s = this.state,
        d = this.data(),
        m = this.model(),
        L = rt.L,
        self = this;
      var vw = rt.vw,
        vh = rt.vh,
        cam = rt.cam,
        z = cam.z,
        ox = cam.ox,
        oy = cam.oy,
        W = rt.W,
        SPR = rt.SPR,
        TAU = 6.2832;
      var calm = rt.calm,
        t = calm ? 40 : now / 1000,
        phone = vw < 640,
        geo = this.geom(vw, vh, !!s.sel),
        i,
        j,
        k,
        x,
        y,
        a,
        e;
      var X = function (wx) {
          return (wx - cam.x) * z + ox;
        },
        Y = function (wy) {
          return (wy - cam.y) * z + oy;
        };
      if (!calm) {
        var dt = now - rt.last;
        rt.last = now;
        if (dt < 200 && rt.fn < 100) {
          rt.fn++;
          if (rt.fn > 40) rt.ft += dt;
          if (rt.fn === 100 && rt.ft / 60 > 30) {
            rt.lite = true;
            if (rt.dpr > 1)
              setTimeout(function () {
                if (!rt.tw) self.measure();
              }, 0);
          }
        }
      }
      var inn = function (gid) {
        var v = W[gid] || 0,
          ds = d.desc[gid];
        for (var q = 0; q < ds.length; q++) v += W[ds[q]] || 0;
        return v > 1 ? 1 : v;
      };
      var ctxW = function (P) {
        var v = W[P] || 0,
          ds = d.desc[P];
        for (var q = 0; q < ds.length; q++) v += 0.5 * (W[ds[q]] || 0);
        return v > 1 ? 1 : v;
      };
      var bodyW = function (gid) {
        return W[d.G[gid].parent] || 0;
      };

      ctx.setTransform(rt.dpr, 0, 0, rt.dpr, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);
      var big = Math.max(vw, vh),
        bkey = "";
      for (k = 0; k < d.groups.length; k++) {
        var g0 = d.groups[k],
          s0 = m.gs[g0.id],
          tg = s0.full ? 1 : s0.named ? 0.84 + (0.16 * s0.found) / s0.total : s0.seen ? 0.74 : 0.52,
          c0 = rt.gb[g0.id];
        if (c0 === undefined) c0 = tg;
        c0 += (tg - c0) * (calm ? 1 : 0.05);
        if (Math.abs(tg - c0) < 0.004) c0 = tg;
        rt.gb[g0.id] = c0;
        bkey += c0.toFixed(2) + ",";
      }
      /* sky and galaxy pictures change little while the view rests, so they are kept in a picture of their own */
      if (rt.tw) this.back(ctx, now);
      else {
        var cvs = ctx.canvas,
          bk = rt.bk;
        if (!bk || bk.width !== cvs.width || bk.height !== cvs.height) {
          bk = rt.bk = document.createElement("canvas");
          bk.width = cvs.width;
          bk.height = cvs.height;
          rt.bkKey = "";
        }
        bkey += [
          cam.x.toFixed(2),
          cam.y.toFixed(2),
          z.toFixed(4),
          Math.round(ox),
          Math.round(oy),
          Object.keys(W).join("+"),
          rt.lite ? 1 : 0,
        ].join(",");
        if (bkey !== rt.bkKey || (!calm && now - rt.bkT > 250)) {
          var bc = bk.getContext("2d");
          bc.setTransform(rt.dpr, 0, 0, rt.dpr, 0, 0);
          this.back(bc, now);
          rt.bkKey = bkey;
          rt.bkT = now;
        }
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
        ctx.drawImage(bk, 0, 0);
        ctx.setTransform(rt.dpr, 0, 0, rt.dpr, 0, 0);
      }

      /* far stars, then stars with depth that stream past when the view zooms */
      var B = rt.bg,
        F = big * 1.6,
        fx = (cam.x * rt.zU * 0.025) / F,
        fy = (cam.y * rt.zU * 0.025) / F,
        fc = -1;
      for (i = 0; i < B.nFar; i++) {
        x = B.u[i] - fx;
        x -= Math.floor(x);
        y = B.v[i] - fy;
        y -= Math.floor(y);
        x = x * F - (F - vw) / 2;
        y = y * F - (F - vh) / 2;
        if (x < 0 || y < 0 || x > vw || y > vh) continue;
        a = B.a[i];
        if (B.tw[i]) a *= 0.7 + 0.3 * Math.sin(t * B.sp[i] + B.ph[i]);
        if (B.c[i] !== fc) {
          fc = B.c[i];
          ctx.fillStyle = rt.FAR[fc];
        }
        ctx.globalAlpha = a;
        ctx.fillRect(x, y, B.s[i], B.s[i]);
      }
      var K = 0.3,
        lz = Math.log(z),
        lz0 = Math.log(rt.pcam.z),
        moving = !!rt.tw,
        pxs = (cam.x * rt.zU * 0.09) / F,
        pys = (cam.y * rt.zU * 0.09) / F,
        px0 = (rt.pcam.x * rt.zU * 0.09) / F,
        py0 = (rt.pcam.y * rt.zU * 0.09) / F;
      ctx.strokeStyle = "#dfe8ff";
      ctx.lineCap = "round";
      for (i = B.nFar; i < B.n; i++) {
        e = B.w[i] - K * lz;
        e -= Math.floor(e);
        var sc = 0.8 / (0.25 + e),
          ux = B.u[i] - pxs,
          uy = B.v[i] - pys;
        ux -= Math.floor(ux);
        uy -= Math.floor(uy);
        x = ox + (ux - 0.5) * F * sc;
        y = oy + (uy - 0.5) * F * sc;
        if (x < -40 || y < -40 || x > vw + 40 || y > vh + 40) continue;
        a = B.a[i] * Math.min(1, e / 0.1) * Math.min(1, (1 - e) / 0.12);
        if (B.tw[i]) a *= 0.72 + 0.28 * Math.sin(t * B.sp[i] + B.ph[i]);
        var sz = B.s[i] * (0.65 + 0.5 * sc);
        if (moving) {
          var e0 = B.w[i] - K * lz0;
          e0 -= Math.floor(e0);
          var ux0 = B.u[i] - px0,
            uy0 = B.v[i] - py0;
          ux0 -= Math.floor(ux0);
          uy0 -= Math.floor(uy0);
          if (Math.abs(e0 - e) < 0.3 && Math.abs(ux0 - ux) < 0.3 && Math.abs(uy0 - uy) < 0.3) {
            var sc0 = 0.8 / (0.25 + e0),
              xp = ox + (ux0 - 0.5) * F * sc0,
              yp = oy + (uy0 - 0.5) * F * sc0;
            if (Math.abs(x - xp) + Math.abs(y - yp) > 1.4) {
              ctx.globalAlpha = a * 0.8;
              ctx.lineWidth = sz * 0.85;
              ctx.beginPath();
              ctx.moveTo(x - (x - xp) * 2.4, y - (y - yp) * 2.4);
              ctx.lineTo(x, y);
              ctx.stroke();
              continue;
            }
          }
        }
        ctx.globalAlpha = a;
        if (B.c[i]) ctx.drawImage(SPR[B.c[i]], x - sz * 2.4, y - sz * 2.4, sz * 4.8, sz * 4.8);
        else ctx.fillRect(x - sz / 2, y - sz / 2, sz, sz);
      }

      /* galaxies and clusters: light that adds up */
      ctx.globalCompositeOperation = "lighter";
      var step = rt.lite ? 2 : 1;
      for (k = 0; k < d.groups.length; k++) {
        var g = d.groups[k],
          b = L.body[g.id],
          gs = m.gs[g.id],
          Gx = rt.gal[g.id];
        var cur = rt.gb[g.id],
          sx = X(b.x),
          sy = Y(b.y),
          Rp = b.R * z;
        if (sx < -Rp * 1.1 || sy < -Rp * 1.1 || sx > vw + Rp * 1.1 || sy > vh + Rp * 1.1) continue;
        var inside = inn(g.id),
          cp = Math.cos(b.phi),
          sp = Math.sin(b.phi),
          spin = calm ? 0 : t * 0.01 * Gx.dir;
        /* a cluster seen from far away is only its picture: its live stars come in as the view gets closer */
        var near = g.parent ? Math.max(0, Math.min(1, (Rp - 40) / 24)) : 1;
        if (!near) continue;
        var D = Gx.dust,
          sizeK = (2 + 1.5 * Math.pow(z, 0.5)) * (g.parent ? 0.78 : 1),
          alphaK = cur * near * (0.85 - 0.2 * inside) * (rt.lite ? 1.5 : 1),
          q = b.q,
          dstep = step * (inside < 0.5 && Rp < 260 ? 2 : 1);
        for (i = 0; i < D.n; i += dstep) {
          var an = D.th[i] + spin,
            rr = D.r[i] * Rp,
            du = rr * Math.cos(an),
            dv = rr * Math.sin(an) * q;
          x = sx + du * cp - dv * sp;
          y = sy + du * sp + dv * cp;
          if (x < -16 || y < -16 || x > vw + 16 || y > vh + 16) continue;
          a = D.b[i] * alphaK;
          if ((i & 7) === 0 && !calm) a *= 0.72 + 0.28 * Math.sin(t * 2.1 + i);
          var ds = D.s[i] * sizeK;
          ctx.globalAlpha = a > 1 ? 1 : a;
          ctx.drawImage(SPR[D.c[i]], x - ds / 2, y - ds / 2, ds, ds);
        }
      }

      /* lanes */
      var lvls = Object.keys(W),
        li;
      for (li = 0; li < lvls.length; li++) {
        var lv = lvls[li],
          w = W[lv];
        if (!(w > 0.02)) continue;
        var lanes = this.lanes(lv);
        for (j = 0; j < lanes.length; j++) {
          var ln = lanes[j],
            A = this.ent(L, ln.src),
            Bn = this.ent(L, ln.dst);
          var ax = X(A.x),
            ay = Y(A.y),
            bx = X(Bn.x),
            by = Y(Bn.y);
          if (
            (ax < -40 && bx < -40) ||
            (ax > vw + 40 && bx > vw + 40) ||
            (ay < -40 && by < -40) ||
            (ay > vh + 40 && by > vh + 40)
          )
            continue;
          var ra = A.R ? A.rr * z * 0.55 : 14,
            rb = Bn.R ? Bn.rr * z * 0.55 : 14,
            dx = bx - ax,
            dy = by - ay,
            len = Math.sqrt(dx * dx + dy * dy);
          if (len < ra + rb + 8) continue;
          var lx = dx / len,
            ly = dy / len;
          ax += lx * ra;
          ay += ly * ra;
          bx -= lx * rb;
          by -= ly * rb;
          len -= ra + rb;
          var key = lv + "|" + ln.key,
            rec = rt.ls[key];
          if (!rec || rec.st !== ln.st) rec = rt.ls[key] = { st: ln.st, t: now };
          /* a lane bends to one side; where that side matters, the layout names it */
          var fixd = L.bend[ln.key],
            age = calm ? 1e6 : now - rec.t,
            bend = (fixd ? fixd * (ln.src < ln.dst ? 1 : -1) : ln.side) * 0.085 * len,
            mx = (ax + bx) / 2 - ly * bend,
            my = (ay + by) / 2 + lx * bend;
          if (ln.st === 2) {
            var p = Math.min(1, Math.max(0, (age - 160) / 650));
            if (p <= 0) continue;
            var qx = ax + (mx - ax) * p,
              qy = ay + (my - ay) * p,
              m2x = mx + (bx - mx) * p,
              m2y = my + (by - my) * p;
            ctx.strokeStyle = "rgb(226,232,250)";
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.quadraticCurveTo(qx, qy, qx + (m2x - qx) * p, qy + (m2y - qy) * p);
            ctx.globalAlpha = 0.13 * w;
            ctx.lineWidth = 2.4 + 0.6 * ln.n;
            ctx.stroke();
            ctx.globalAlpha = 0.8 * w;
            ctx.lineWidth = 1;
            ctx.stroke();
            if (p >= 1 && !calm) {
              var pu = ((t * 0.21 + ln.h) % 1) * 2.6;
              if (pu < 1) {
                var iu = 1 - pu;
                ctx.globalAlpha = 0.7 * Math.sin(Math.PI * pu) * w;
                ctx.drawImage(
                  SPR[0],
                  iu * iu * ax + 2 * iu * pu * mx + pu * pu * bx - 7,
                  iu * iu * ay + 2 * iu * pu * my + pu * pu * by - 7,
                  14,
                  14,
                );
              }
            }
          } else {
            ctx.strokeStyle = "rgb(200,208,232)";
            ctx.setLineDash([1, 6]);
            ctx.lineDashOffset = calm ? 0 : -t * 7;
            ctx.lineWidth = 1.3;
            ctx.globalAlpha = 0.5 * w * Math.min(1, age / 500);
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.quadraticCurveTo(mx, my, bx, by);
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
      }

      /* rings around galaxies and clusters */
      for (k = 0; k < d.groups.length; k++) {
        var g2 = d.groups[k],
          b2 = L.body[g2.id],
          st2 = m.gs[g2.id],
          bw = bodyW(g2.id),
          sx2 = X(b2.x),
          sy2 = Y(b2.y),
          Rz = b2.R * z;
        if (sx2 < -Rz || sy2 < -Rz || sx2 > vw + Rz || sy2 > vh + Rz) continue;
        var ell = function (rad, alpha, width, color, a0, a1) {
          if (alpha <= 0.01) return;
          ctx.save();
          ctx.translate(sx2, sy2);
          ctx.rotate(b2.phi);
          ctx.scale(1, b2.q);
          ctx.beginPath();
          ctx.arc(0, 0, rad, a0 || 0, a1 || TAU);
          ctx.restore();
          ctx.globalAlpha = alpha > 1 ? 1 : alpha;
          ctx.lineWidth = width;
          ctx.strokeStyle = color;
          ctx.stroke();
        };
        var dn = rt.done[g2.id],
          dage = dn ? now - dn : -1;
        if (dage >= 0 && dage < 1600 && !calm) {
          var dq = dage / 1600;
          ell(Rz * (0.1 + 1.25 * dq), (1 - dq) * 0.9, 1.6 * (1 - dq) + 0.5, "rgb(236,214,160)");
        }
        if (bw > 0.03) {
          if (st2.full && dage !== -1 ? dage > 500 : st2.full) {
            ell(Rz * 0.93, 0.5 * bw, 1, "rgb(236,214,160)");
            ell(Rz * 0.99, 0.16 * bw, 1, "rgb(236,214,160)");
            if (!calm) ell(Rz * 0.93, 0.85 * bw, 1.4, "rgb(246,234,200)", t * 0.5, t * 0.5 + 0.7);
          } else if (st2.reach > 0) {
            for (j = 0; j < 2; j++) {
              var ph = calm ? 0.3 + 0.45 * j : (t * 0.3 + k * 0.31 + j * 0.5) % 1;
              ell(Rz * (0.1 + 0.9 * ph), (1 - ph) * Math.min(1, ph * 5) * 0.5 * bw, 1, "rgb(226,232,250)");
            }
          }
          if (rt.hover === g2.id) ell(Rz * 0.86, 0.6, 1.2, "rgb(255,255,255)");
        }
      }

      /* stars and signals */
      var nodeR = {};
      for (k = 0; k < d.nodes.length; k++) {
        var n = d.nodes[k],
          id = n.id,
          A2 = ctxW(n.g),
          up = m.up[id],
          born = rt.born[id],
          nage = born ? now - born : 1e7;
        if (calm) nage = 1e7;
        if (!up && !m.reach[id]) continue;
        var ps = L.pos[id],
          nx = X(ps.x),
          ny = Y(ps.y);
        if (nx < -90 || ny < -90 || nx > vw + 90 || ny > vh + 90) continue;
        var KS = rt.KS[n.k],
          rgb = d.RGB[n.k];
        if (up && nage >= 0) {
          var base = (n.k === "q" ? 15 : 11.5) * (0.4 + 0.6 * A2),
            pul = calm ? 1 : 1 + 0.05 * Math.sin(t * 1.7 + k),
            fl = nage < 900 ? 1 - nage / 900 : 0;
          nodeR[id] = base;
          var r1 = base * 2.5 * pul * (1 + 1.7 * fl);
          ctx.globalAlpha = Math.min(1, 0.5 + 0.5 * fl);
          ctx.drawImage(KS, nx - r1, ny - r1, r1 * 2, r1 * 2);
          var r2 = base * 0.95 * (1 + 0.9 * fl);
          ctx.globalAlpha = 1;
          ctx.drawImage(rt.HOT, nx - r2, ny - r2, r2 * 2, r2 * 2);
          var sl = base * (n.k === "q" ? 3 : 1.9) * (1 + 1.9 * fl),
            sw = Math.max(1.5, base * 0.18);
          ctx.globalAlpha = 0.5 * (0.35 + 0.65 * A2);
          ctx.drawImage(rt.SPH, nx - sl, ny - sw / 2, sl * 2, sw);
          ctx.drawImage(rt.SPV, nx - sw / 2, ny - sl, sw, sl * 2);
          if (nage < 1200) {
            var nq = nage / 1200;
            ctx.globalAlpha = (1 - nq) * 0.85;
            ctx.strokeStyle = "rgb(" + rgb + ")";
            ctx.lineWidth = 1.4 * (1 - nq) + 0.4;
            ctx.beginPath();
            ctx.arc(nx, ny, base + nq * 96, 0, TAU);
            ctx.stroke();
            ctx.globalAlpha = (1 - nq) * 0.4;
            ctx.beginPath();
            ctx.arc(nx, ny, base + nq * 52, 0, TAU);
            ctx.stroke();
          }
          if (s.sel === id && A2 > 0.5) {
            var ro = calm ? 0.6 : t * 0.9;
            ctx.globalAlpha = 0.9;
            ctx.strokeStyle = "rgb(226,232,250)";
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.arc(nx, ny, base + 13, ro, ro + 1.9);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(nx, ny, base + 13, ro + 3.1416, ro + 5.04);
            ctx.stroke();
          }
          if (rt.hover === id) {
            ctx.globalAlpha = 0.7;
            ctx.strokeStyle = "rgb(255,255,255)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(nx, ny, base + 9, 0, TAU);
            ctx.stroke();
          }
        } else if (A2 > 0.03) {
          var bp = calm ? 0.4 : (t * 0.55 + k * 0.37) % 1,
            hv = rt.hover === id ? 1.5 : 1;
          nodeR[id] = 10;
          ctx.globalAlpha = Math.min(1, 0.9 * A2 * hv);
          ctx.drawImage(KS, nx - 9, ny - 9, 18, 18);
          ctx.strokeStyle = "rgb(" + rgb + ")";
          ctx.lineWidth = 1;
          ctx.globalAlpha = Math.min(1, 0.6 * A2 * hv);
          ctx.beginPath();
          ctx.arc(nx, ny, 10, 0, TAU);
          ctx.stroke();
          ctx.globalAlpha = (1 - bp) * 0.75 * A2;
          ctx.beginPath();
          ctx.arc(nx, ny, 10 + bp * 24, 0, TAU);
          ctx.stroke();
        }
        var pg = rt.ping[id],
          page = pg ? now - pg : -1;
        if (page >= 0 && page < 2000 && !calm) {
          for (j = 0; j < 3; j++) {
            var pq = (page - j * 260) / 1200;
            if (pq > 0 && pq < 1) {
              ctx.globalAlpha = (1 - pq) * 0.8;
              ctx.strokeStyle = "rgb(226,232,250)";
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              ctx.arc(nx, ny, 12 + pq * 58, 0, TAU);
              ctx.stroke();
            }
          }
        }
      }

      /* words */
      ctx.globalCompositeOperation = "source-over";
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ctx.lineJoin = "round";
      var FAM = "'Inter Tight', Helvetica, Arial, sans-serif",
        FT = "500 " + (phone ? 12.5 : 13) + "px " + FAM,
        FB = "600 " + (phone ? 13.5 : 14.5) + "px " + FAM,
        FS = "500 " + (phone ? 11 : 11.5) + "px " + FAM,
        FC = "600 10px " + FAM;
      var txt = function (str, tx, ty, font, fill, alpha) {
        if (alpha <= 0.02) return;
        ctx.font = font;
        ctx.globalAlpha = alpha > 1 ? 1 : alpha;
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = "rgba(5,6,11,0.8)";
        ctx.strokeText(str, tx, ty);
        ctx.fillStyle = fill;
        ctx.fillText(str, tx, ty);
      };
      for (k = 0; k < d.groups.length; k++) {
        var g3 = d.groups[k],
          b3 = L.body[g3.id],
          st3 = m.gs[g3.id],
          bw3 = bodyW(g3.id);
        if (bw3 <= 0.03) continue;
        var lx3 = X(b3.x),
          ly3 = Y(b3.y) + b3.ey * z * (g3.parent ? 0.95 : 0.8) + 9;
        if (lx3 < -80 || ly3 < geo.top - 12 || lx3 > vw + 80 || ly3 > vh - geo.bottom + 14) continue;
        var nm = st3.named ? g3.name : st3.seen ? "Unknown " + g3.word : "";
        var sub = st3.full
          ? "✓ " + st3.total + " / " + st3.total + " charted"
          : st3.named
            ? st3.found + " / " + st3.total + " charted"
            : st3.seen
              ? st3.reach + (st3.reach === 1 ? " signal" : " signals")
              : "Uncharted";
        var subC = st3.full ? "#e6cf9a" : st3.named ? "#8b93ad" : st3.seen ? "#cfd6ea" : "#7a829c";
        var subA = bw3 * (st3.seen && !st3.named && !calm ? 0.7 + 0.3 * Math.sin(t * 3) : 1);
        if (nm) {
          txt(nm, lx3, ly3, FB, st3.named ? "#e9ecf6" : "#aab1c8", bw3);
          ly3 += phone ? 18 : 20;
        }
        txt(sub, lx3, ly3, FS, subC, subA);
      }
      var maxW = phone ? 108 : 132,
        lh = phone ? 15.5 : 16.5;
      for (k = 0; k < d.nodes.length; k++) {
        var n4 = d.nodes[k],
          id4 = n4.id,
          A4 = ctxW(n4.g);
        if (A4 <= 0.04) continue;
        var up4 = m.up[id4];
        if (!up4 && !m.reach[id4]) continue;
        var p4 = L.pos[id4],
          x4 = X(p4.x),
          y4 = Y(p4.y);
        if (x4 < -80 || y4 < -40 || x4 > vw + 80 || y4 > vh + 20) continue;
        var born4 = rt.born[id4],
          age4 = born4 && !calm ? now - born4 : 1e7,
          lo4 = geo.top - 12,
          hi4 = vh - geo.bottom + 14;
        if (up4 && age4 >= 0) {
          var fade = Math.min(1, Math.max(0, (age4 - 220) / 450)),
            r4 = (nodeR[id4] || 11) * 1.15 + 8,
            lines = this.wrap(ctx, n4.label, maxW, FT);
          if (!n4.g && y4 - r4 - 16 > lo4 && y4 - r4 - 16 < hi4 && x4 > 52 && x4 < vw - 52)
            txt("YOU START HERE", x4, y4 - r4 - 16, FC, "#f0a9bb", A4 * fade * 0.95);
          if (y4 + r4 > lo4 && y4 + r4 < hi4)
            for (j = 0; j < lines.length; j++) txt(lines[j], x4, y4 + r4 + j * lh, FT, "#e9ecf6", A4 * fade);
        } else {
          if (y4 + 17 > lo4 && y4 + 17 < hi4)
            txt(d.KW[n4.k].toUpperCase() + " · " + d.deg[id4], x4, y4 + 17, FC, "#aab1c8", A4 * 0.95);
        }
      }

      /* markers for lanes that leave the view */
      /* on a phone the open details card takes half the screen: the markers wait until it is shut */
      var placed = [],
        quiet = phone && s.sel && s.open;
      for (li = 0; li < lvls.length; li++) {
        var lv5 = lvls[li],
          w5 = W[lv5];
        if (quiet || !(w5 > 0.05)) continue;
        var outs = this.outside(lv5);
        for (j = 0; j < outs.length; j++) {
          var e5 = this.ent(L, outs[j].id),
            sx5 = X(e5.x),
            sy5 = Y(e5.y),
            mk = this.edgePoint(geo, vw, vh, sx5, sy5);
          if (!mk.out) continue;
          /* a star that is itself in view, close to the edge, needs no marker beside it */
          if (!e5.R && sx5 > 8 && sx5 < vw - 8 && sy5 > geo.top && sy5 < vh - geo.bottom) continue;
          /* on a phone a message at the top covers the markers there while it shows */
          if (phone && s.toast && mk.y < 176) continue;
          var ca = Math.cos(mk.ang),
            sa = Math.sin(mk.ang),
            pu5 = calm ? 1 : 0.75 + 0.25 * Math.sin(t * 2.6 + j);
          ctx.globalAlpha = w5 * pu5;
          ctx.fillStyle = outs[j].st === 2 ? "#e2e8fa" : "#aab1c8";
          ctx.beginPath();
          ctx.moveTo(mk.x + ca * 8, mk.y + sa * 8);
          ctx.lineTo(mk.x - ca * 4 - sa * 5.5, mk.y - sa * 4 + ca * 5.5);
          ctx.lineTo(mk.x - ca * 4 + sa * 5.5, mk.y - sa * 4 - ca * 5.5);
          ctx.closePath();
          ctx.fill();
          var nm5 = this.nameOf(outs[j].id);
          if (phone && nm5.length > 24) nm5 = nm5.slice(0, 22) + "…";
          ctx.font = FS;
          var tw5 = ctx.measureText(nm5).width,
            tx5 = mk.x - ca * 18,
            ty5 = mk.y - sa * 18 - 7 + (sa > 0.6 ? -8 : sa < -0.6 ? 8 : 0);
          var x05 = ca > 0.35 ? tx5 - tw5 : ca < -0.35 ? tx5 : tx5 - tw5 / 2,
            tries = 0;
          /* two names that would sit on each other are stacked */
          while (
            tries < 3 &&
            placed.some(function (r) {
              return x05 < r[1] + 8 && x05 + tw5 > r[0] - 8 && Math.abs(ty5 - r[2]) < 14;
            })
          ) {
            ty5 += sa > 0.6 ? -15 : 15;
            tries++;
          }
          placed.push([x05, x05 + tw5, ty5]);
          ctx.textAlign = ca > 0.35 ? "right" : ca < -0.35 ? "left" : "center";
          txt(nm5, tx5, ty5, FS, "#cdd3e4", w5);
          ctx.textAlign = "center";
        }
      }

      ctx.globalAlpha = 1;
    }
    /* the still part of a frame: the sky, the galaxy pictures and the dark edge */
    back(c, now) {
      var rt = this.rt,
        d = this.data(),
        L = rt.L,
        vw = rt.vw,
        vh = rt.vh,
        cam = rt.cam,
        z = cam.z,
        ox = cam.ox,
        oy = cam.oy,
        W = rt.W,
        t = rt.calm ? 40 : now / 1000,
        k,
        q;
      var big = Math.max(vw, vh),
        zr = Math.log(z / rt.zU),
        nw = big * 1.22 * (1 + 0.06 * zr);
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      c.fillStyle = "#05060b";
      c.fillRect(0, 0, vw, vh);
      c.imageSmoothingEnabled = true;
      c.imageSmoothingQuality = rt.tw ? "low" : "medium";
      c.drawImage(rt.neb, (vw - nw) / 2 - cam.x * rt.zU * 0.04, (vh - nw) / 2 - cam.y * rt.zU * 0.04, nw, nw);
      if (rt.grain && !rt.tw && !rt.lite) {
        c.fillStyle = rt.grain;
        c.fillRect(0, 0, vw, vh);
      }
      c.globalCompositeOperation = "lighter";
      for (k = 0; k < d.groups.length; k++) {
        var g = d.groups[k],
          b = L.body[g.id],
          Gx = rt.gal[g.id],
          cur = rt.gb[g.id] || 0,
          sx = (b.x - cam.x) * z + ox,
          sy = (b.y - cam.y) * z + oy,
          Rp = b.R * z;
        if (sx < -Rp * 1.45 || sy < -Rp * 1.45 || sx > vw + Rp * 1.45 || sy > vh + Rp * 1.45) continue;
        var inside = W[g.id] || 0,
          ds = d.desc[g.id];
        for (q = 0; q < ds.length; q++) inside += W[ds[q]] || 0;
        if (inside > 1) inside = 1;
        var hs = Rp / 0.94,
          hr = Rp * 1.4;
        c.save();
        c.translate(sx, sy);
        c.rotate(b.phi);
        c.scale(1, b.q);
        c.globalAlpha = Math.min(1, cur * 0.45 * (1 - 0.7 * inside));
        c.drawImage(rt.SOFT[Gx.halo], -hr, -hr, hr * 2, hr * 2);
        c.rotate(rt.calm ? 0 : t * 0.01 * Gx.dir);
        /* from inside, a galaxy is a quiet backdrop for its stars and lanes */
        c.globalAlpha = Math.min(1, cur * (1 - 0.66 * inside));
        c.drawImage(Gx.img, -hs, -hs, hs * 2, hs * 2);
        c.restore();
      }
      c.globalCompositeOperation = "source-over";
      c.globalAlpha = 1;
      var vg = c.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.42, vw / 2, vh / 2, big * 0.8);
      vg.addColorStop(0, "rgba(2,3,9,0)");
      vg.addColorStop(1, "rgba(2,3,9,0.6)");
      c.fillStyle = vg;
      c.fillRect(0, 0, vw, vh);
    }
  }

  var el = document.getElementById("atlas"),
    src = document.getElementById("atlas-data"),
    cv = el ? el.querySelector("canvas") : null;
  if (!el || !src) return;
  try {
    if (!cv || !cv.getContext || !cv.getContext("2d")) throw new Error("atlas: no canvas");
    el.hidden = false;
    new Atlas(el, cv, JSON.parse(src.textContent)).mount();
  } catch (err) {
    /* without the atlas the list below it still holds everything */
    el.hidden = true;
    if (window.console) console.error(err);
  }
})();
