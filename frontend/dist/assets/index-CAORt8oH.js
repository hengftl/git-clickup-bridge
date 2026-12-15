(function(){const n=document.createElement("link").relList;if(n&&n.supports&&n.supports("modulepreload"))return;for(const o of document.querySelectorAll('link[rel="modulepreload"]'))a(o);new MutationObserver(o=>{for(const t of o)if(t.type==="childList")for(const r of t.addedNodes)r.tagName==="LINK"&&r.rel==="modulepreload"&&a(r)}).observe(document,{childList:!0,subtree:!0});function s(o){const t={};return o.integrity&&(t.integrity=o.integrity),o.referrerPolicy&&(t.referrerPolicy=o.referrerPolicy),o.crossOrigin==="use-credentials"?t.credentials="include":o.crossOrigin==="anonymous"?t.credentials="omit":t.credentials="same-origin",t}function a(o){if(o.ep)return;o.ep=!0;const t=s(o);fetch(o.href,t)}})();const I="/api";let v="dashboard",i=null,k=[],h=[],$=[],l=null,y=[],C="";async function c(e,n){const s=await fetch(`${I}${e}`,{headers:{"Content-Type":"application/json"},...n});if(!s.ok){const a=await s.text();throw new Error(a)}return s.json()}async function R(){p();try{await Promise.all([T(),w(),f(),S()])}catch(e){console.error("Data load error:",e)}p()}async function T(){i=await c("/dashboard/stats")}async function w(){k=await c("/repositories")}async function f(){h=await c("/review/suggestions")}async function S(){l=await c("/settings")}async function A(){$=await c("/logs/sync")}async function L(){try{y=await c("/clickup/workspaces"),y.length>0&&!C&&(C=y[0].id)}catch(e){console.warn("Clickup workspaces load error:",e)}}function p(){var n,s;const e=document.getElementById("app");e&&(e.innerHTML=`
    <!-- Top Navigation Bar -->
    <header class="bg-slate-950/80 backdrop-blur border-b border-slate-800 sticky top-0 z-50">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div class="flex items-center space-x-3">
          <img src="/logo-transparent.png" alt="Git-ClickUp Bridge Logo" class="h-10 w-10 object-contain rounded-xl drop-shadow-[0_4px_12px_rgba(123,104,238,0.35)]" />
          <div>
            <div class="flex items-center space-x-2">
              <span class="text-base font-bold tracking-tight text-white">Git-ClickUp Bridge</span>
              <span class="px-2 py-0.5 text-[10px] font-semibold bg-brand-500/20 text-brand-400 rounded-full border border-brand-500/30">v1.0</span>
            </div>
            <p class="text-[11px] text-slate-400 leading-none">Code more. Manage less.</p>
          </div>
        </div>

        <nav class="flex items-center space-x-1 sm:space-x-2">
          ${g("dashboard","📊 Dashboard")}
          ${g("repositories","📦 Repositories")}
          ${g("review",`⚖️ Task Review ${h.filter(a=>a.status==="PENDING_REVIEW").length>0?`<span class="ml-1 px-1.5 py-0.2 bg-amber-500 text-slate-950 font-bold rounded-full text-[10px]">${h.filter(a=>a.status==="PENDING_REVIEW").length}</span>`:""}`)}
          ${g("clickup","🎯 ClickUp Setup")}
          ${g("logs","📜 Logs")}
          ${g("settings","⚙️ Settings")}
        </nav>

        <div class="flex items-center space-x-3">
          <div class="flex items-center space-x-1.5 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-full text-xs">
            <span class="h-2 w-2 rounded-full ${(n=l==null?void 0:l.clickup)!=null&&n.isConfigured?"bg-emerald-400 animate-pulse":"bg-rose-400"}"></span>
            <span class="text-slate-300 font-medium">${(s=l==null?void 0:l.clickup)!=null&&s.isConfigured?"ClickUp Online":"ClickUp Disconnected"}</span>
          </div>
        </div>
      </div>
    </header>

    <!-- Main Content Area -->
    <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
      ${P()}
    </main>

    <!-- Footer -->
    <footer class="bg-slate-950 border-t border-slate-900 py-6 text-center text-xs text-slate-500">
      <p>Git-ClickUp Bridge &copy; 2026. Empowering developers to build without friction.</p>
    </footer>
  `,M())}function g(e,n){return`
    <button 
      data-tab="${e}" 
      class="tab-btn px-3.5 py-2 text-xs font-semibold rounded-lg transition-all duration-150 flex items-center ${v===e?"bg-brand-600 text-white shadow-md shadow-brand-600/30":"text-slate-400 hover:text-white hover:bg-slate-800"}">
      ${n}
    </button>
  `}function P(){switch(v){case"dashboard":return E();case"repositories":return N();case"review":return U();case"clickup":return j();case"logs":return O();case"settings":return D();default:return E()}}function E(){var n,s;const e=(i==null?void 0:i.overview)||{totalRepositories:0,totalCommits:0,totalTasksCreated:0,totalTasksUpdated:0,pendingReview:0,failedSyncs:0};return`
    <div class="space-y-8">
      <!-- Metric Cards Grid -->
      <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        ${m("Connected Repos",e.totalRepositories,"📦","text-indigo-400","bg-indigo-950/40 border-indigo-900/50")}
        ${m("Commits Analyzed",e.totalCommits,"🔍","text-cyan-400","bg-cyan-950/40 border-cyan-900/50")}
        ${m("Tasks Created",e.totalTasksCreated,"✨","text-emerald-400","bg-emerald-950/40 border-emerald-900/50")}
        ${m("Tasks Updated",e.totalTasksUpdated,"🔄","text-blue-400","bg-blue-950/40 border-blue-900/50")}
        ${m("Pending Review",e.pendingReview,"⏳","text-amber-400","bg-amber-950/40 border-amber-900/50")}
        ${m("Failed Syncs",e.failedSyncs,"⚠️","text-rose-400","bg-rose-950/40 border-rose-900/50")}
      </div>

      <!-- Quick Action / Webhook Banner -->
      <div class="bg-gradient-to-r from-brand-900/40 via-indigo-950/30 to-slate-900 border border-brand-500/30 rounded-2xl p-6 relative overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <span class="text-xs font-bold text-brand-400 uppercase tracking-wider">Automated Webhook Endpoint</span>
          <h2 class="text-xl font-bold text-white mt-1">Ready to receive GitHub webhook triggers</h2>
          <p class="text-sm text-slate-300 mt-1 max-w-xl">
            Configure your GitHub repo to dispatch events to: <code class="px-2 py-0.5 bg-slate-950 rounded text-brand-300 border border-brand-500/30">POST /api/webhooks/github</code> with signature verification.
          </p>
        </div>
        <div class="flex gap-2">
          <button id="btn-quick-test" class="px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-brand-600/30 transition">
            🚀 Trigger Test Webhook
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <!-- Recent Activities -->
        <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-6">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-base font-bold text-white flex items-center gap-2">
              <span>💻</span> Recent Development Activities
            </h3>
            <span class="text-xs text-slate-500">${((n=i==null?void 0:i.recentActivities)==null?void 0:n.length)||0} recent commits</span>
          </div>
          
          <div class="space-y-3">
            ${i!=null&&i.recentActivities&&i.recentActivities.length>0?i.recentActivities.map(a=>{var o,t;return`
              <div class="p-3.5 bg-slate-900/70 border border-slate-800/80 rounded-xl hover:border-slate-700 transition">
                <div class="flex items-start justify-between">
                  <div class="flex items-center gap-2">
                    <span class="px-2 py-0.5 bg-slate-800 text-slate-300 rounded font-mono text-[11px]">${a.sha.slice(0,7)}</span>
                    <span class="text-xs text-indigo-400 font-semibold">${((o=a.repository)==null?void 0:o.fullName)||"Repo"}</span>
                    <span class="text-xs text-slate-500">• branch: ${a.branch}</span>
                  </div>
                  <span class="text-[11px] text-slate-500">${new Date(a.createdAt).toLocaleTimeString()}</span>
                </div>
                <p class="text-sm text-slate-200 mt-2 font-medium">${b(a.message.split(`
`)[0])}</p>
                <div class="mt-2 flex items-center justify-between text-xs text-slate-400">
                  <span>Author: ${a.authorName||"Dev"}</span>
                  <span class="text-[11px] text-slate-500">${((t=a.changedFiles)==null?void 0:t.length)||0} files</span>
                </div>
              </div>
            `}).join(""):`
              <div class="text-center py-10 text-slate-500 text-xs">
                No development activities recorded yet. Push a commit or trigger a test webhook!
              </div>
            `}
          </div>
        </div>

        <!-- Recent ClickUp Tasks Generated -->
        <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-6">
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-base font-bold text-white flex items-center gap-2">
              <span>🎯</span> Recent ClickUp Tasks Generated
            </h3>
            <span class="text-xs text-slate-500">${((s=i==null?void 0:i.recentTasks)==null?void 0:s.length)||0} synchronized</span>
          </div>

          <div class="space-y-3">
            ${i!=null&&i.recentTasks&&i.recentTasks.length>0?i.recentTasks.map(a=>{var o;return`
              <div class="p-3.5 bg-slate-900/70 border border-slate-800/80 rounded-xl hover:border-slate-700 transition flex items-start justify-between">
                <div>
                  <div class="flex items-center gap-2">
                    <span class="px-2 py-0.5 bg-emerald-950 text-emerald-400 border border-emerald-800/50 rounded font-mono text-[11px]">#${a.clickUpId}</span>
                    <span class="text-xs text-slate-400">${((o=a.repository)==null?void 0:o.fullName)||"Repo"}</span>
                  </div>
                  <h4 class="text-sm font-semibold text-white mt-1.5">${b(a.title)}</h4>
                </div>
                <a href="${a.url}" target="_blank" class="px-3 py-1 bg-slate-800 hover:bg-brand-600 text-slate-300 hover:text-white rounded-lg text-xs font-semibold transition ml-3 whitespace-nowrap">
                  Open ↗
                </a>
              </div>
            `}).join(""):`
              <div class="text-center py-10 text-slate-500 text-xs">
                No ClickUp tasks created yet.
              </div>
            `}
          </div>
        </div>
      </div>
    </div>
  `}function m(e,n,s,a,o){return`
    <div class="p-4 rounded-xl border ${o} transition">
      <div class="flex items-center justify-between">
        <span class="text-lg">${s}</span>
        <span class="text-2xl font-black ${a}">${n}</span>
      </div>
      <p class="text-xs font-semibold text-slate-400 mt-2">${e}</p>
    </div>
  `}function N(){return`
    <div class="space-y-6">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-xl font-bold text-white">Connected Repositories</h2>
          <p class="text-xs text-slate-400 mt-1">Manage GitHub repositories and configure per-repository ClickUp target lists.</p>
        </div>
        <button id="btn-add-repo" class="px-4 py-2 bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-brand-600/30 transition">
          + Register Repository
        </button>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        ${k.map(e=>{var n,s,a,o,t,r;return`
          <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition">
            <div class="flex items-start justify-between">
              <div>
                <div class="flex items-center gap-2">
                  <h3 class="text-base font-bold text-white font-mono">${b(e.fullName)}</h3>
                  <span class="px-2 py-0.5 rounded text-[10px] font-bold ${e.isActive?"bg-emerald-950 text-emerald-400 border border-emerald-800":"bg-slate-800 text-slate-400"}">
                    ${e.isActive?"ACTIVE":"PAUSED"}
                  </span>
                </div>
                <p class="text-xs text-slate-400 mt-1">Mode: <strong class="text-indigo-400">${((n=e.config)==null?void 0:n.operatingMode)||"AUTOMATIC"}</strong> | Min Confidence: <strong>${((((s=e.config)==null?void 0:s.autoApproveMinScore)||.8)*100).toFixed(0)}%</strong></p>
              </div>
              <button data-toggle-repo="${e.id}" class="text-xs px-2.5 py-1 bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 rounded-lg">
                ${e.isActive?"Pause":"Activate"}
              </button>
            </div>

            <div class="mt-4 pt-3 border-t border-slate-900 grid grid-cols-3 gap-2 text-center text-xs">
              <div class="p-2 bg-slate-900/50 rounded-lg">
                <span class="text-slate-500 block text-[10px]">Commits</span>
                <span class="font-bold text-white">${((a=e._count)==null?void 0:a.commits)||0}</span>
              </div>
              <div class="p-2 bg-slate-900/50 rounded-lg">
                <span class="text-slate-500 block text-[10px]">Suggestions</span>
                <span class="font-bold text-white">${((o=e._count)==null?void 0:o.taskSuggestions)||0}</span>
              </div>
              <div class="p-2 bg-slate-900/50 rounded-lg">
                <span class="text-slate-500 block text-[10px]">ClickUp Tasks</span>
                <span class="font-bold text-emerald-400">${((t=e._count)==null?void 0:t.clickupTasks)||0}</span>
              </div>
            </div>

            <div class="mt-4 flex items-center justify-between text-xs">
              <span class="text-slate-500 text-[11px]">List ID: <code class="text-slate-300">${((r=e.config)==null?void 0:r.targetListId)||"Not configured"}</code></span>
              <button data-edit-repo="${e.id}" class="text-xs text-brand-400 hover:text-brand-300 font-semibold">
                Configure List & Rules &rarr;
              </button>
            </div>
          </div>
        `}).join("")}
      </div>

      ${k.length===0?`
        <div class="text-center py-16 bg-slate-950/40 border border-dashed border-slate-800 rounded-2xl">
          <p class="text-slate-400 text-sm">No repositories connected yet.</p>
          <button id="btn-add-repo-empty" class="mt-3 px-4 py-2 bg-brand-600 text-white font-semibold text-xs rounded-xl">Register your first repository</button>
        </div>
      `:""}
    </div>
  `}function U(){const e=h.filter(s=>s.status==="PENDING_REVIEW"),n=h.filter(s=>s.status!=="PENDING_REVIEW");return`
    <div class="space-y-6">
      <div>
        <h2 class="text-xl font-bold text-white">Task Review Center</h2>
        <p class="text-xs text-slate-400 mt-1">Review AI-synthesized task suggestions, edit proposed descriptions, and approve or reject synchronizations.</p>
      </div>

      <div class="space-y-4">
        <h3 class="text-sm font-bold uppercase tracking-wider text-amber-400 flex items-center gap-2">
          <span>⏳</span> Pending Review (${e.length})
        </h3>

        ${e.length>0?e.map(s=>{var a,o;return`
          <div class="bg-slate-950/80 border border-amber-900/40 rounded-2xl p-6 shadow-xl space-y-4">
            <div class="flex items-start justify-between">
              <div>
                <div class="flex items-center gap-2">
                  <span class="px-2 py-0.5 bg-brand-950 border border-brand-800 text-brand-300 rounded font-bold text-[10px]">${s.action}</span>
                  <span class="px-2 py-0.5 bg-indigo-950 text-indigo-300 rounded text-[10px] font-semibold">${((a=s.analysis)==null?void 0:a.category)||"Feature"}</span>
                  <span class="px-2 py-0.5 bg-slate-800 text-slate-300 rounded text-[10px] font-mono">Conf: ${(s.confidenceScore*100).toFixed(0)}%</span>
                  <span class="text-xs text-slate-500 font-medium">${((o=s.repository)==null?void 0:o.fullName)||"Repo"}</span>
                </div>
                <h4 class="text-lg font-bold text-white mt-2">${b(s.proposedTitle)}</h4>
              </div>

              <div class="flex items-center gap-2">
                <button data-approve="${s.id}" class="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-emerald-600/30 transition">
                  ✓ Approve & Sync
                </button>
                <button data-reject="${s.id}" class="px-3 py-2 bg-rose-950/60 border border-rose-800/80 hover:bg-rose-900 text-rose-300 font-semibold text-xs rounded-xl transition">
                  ✕ Reject
                </button>
              </div>
            </div>

            <!-- AI Reasoning -->
            <div class="p-3 bg-slate-900/80 border border-slate-800 rounded-xl text-xs text-slate-300">
              <strong class="text-amber-400">AI Reasoning:</strong> ${b(s.decisionReason)}
            </div>

            <!-- Description Preview -->
            <div class="p-4 bg-slate-900 border border-slate-800 rounded-xl text-xs text-slate-300 whitespace-pre-wrap font-sans max-h-48 overflow-y-auto">
              ${b(s.proposedDescription)}
            </div>
          </div>
        `}).join(""):`
          <div class="text-center py-12 bg-slate-950/40 border border-slate-800/60 rounded-2xl text-xs text-slate-500">
            🎉 All suggestions have been reviewed! No items pending approval.
          </div>
        `}

        <h3 class="text-sm font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2 mt-8">
          <span>📜</span> Recent Processed Suggestions (${n.length})
        </h3>
        <div class="space-y-3">
          ${n.slice(0,10).map(s=>{var a,o,t;return`
            <div class="p-4 bg-slate-950/40 border border-slate-900 rounded-xl flex items-center justify-between text-xs">
              <div>
                <div class="flex items-center gap-2">
                  <span class="px-2 py-0.5 rounded text-[10px] font-bold ${s.status==="SYNCED"?"bg-emerald-950 text-emerald-400":s.status==="REJECTED"?"bg-rose-950 text-rose-400":"bg-slate-800 text-slate-400"}">${s.status}</span>
                  <span class="font-semibold text-white">${b(s.proposedTitle)}</span>
                </div>
                <p class="text-[11px] text-slate-500 mt-1">${((a=s.repository)==null?void 0:a.fullName)||"Repo"} • Commit: ${((t=(o=s.commit)==null?void 0:o.sha)==null?void 0:t.slice(0,7))||"N/A"}</p>
              </div>

              ${s.clickupTaskUrl?`
                <a href="${s.clickupTaskUrl}" target="_blank" class="px-2.5 py-1 bg-slate-900 text-brand-400 hover:text-white rounded border border-slate-800 font-semibold">
                  View ClickUp Task ↗
                </a>
              `:""}
            </div>
          `}).join("")}
        </div>
      </div>
    </div>
  `}function j(){return`
    <div class="max-w-3xl space-y-6">
      <div>
        <h2 class="text-xl font-bold text-white">ClickUp Integration</h2>
        <p class="text-xs text-slate-400 mt-1">Configure your ClickUp Personal API Token and browse target spaces & lists.</p>
      </div>

      <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-6 space-y-4">
        <h3 class="text-base font-bold text-white">ClickUp Authentication</h3>
        <p class="text-xs text-slate-400">
          Obtain your token in ClickUp via <strong>Settings &rarr; Apps &rarr; API Token</strong> (starts with <code>pk_...</code>).
        </p>

        <div class="space-y-2">
          <label class="text-xs font-semibold text-slate-300">Personal API Token</label>
          <div class="flex gap-2">
            <input 
              id="clickup-token-input" 
              type="password" 
              placeholder="pk_282676290_..." 
              class="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-600 focus:outline-none focus:border-brand-500"
            />
            <button id="btn-save-token" class="px-5 py-2.5 bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs rounded-xl shadow-lg shadow-brand-600/30 transition">
              Save & Connect
            </button>
          </div>
        </div>

        <div id="clickup-status-msg" class="text-xs"></div>
      </div>

      <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-6 space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="text-base font-bold text-white">Browse Workspaces & Lists</h3>
          <button id="btn-load-workspaces" class="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 font-semibold rounded-lg">
            Fetch Workspaces
          </button>
        </div>

        <div id="workspaces-container" class="space-y-3 text-xs text-slate-400">
          <p>Click "Fetch Workspaces" to inspect available ClickUp teams and lists.</p>
        </div>
      </div>
    </div>
  `}function O(){return`
    <div class="space-y-6">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-xl font-bold text-white">Synchronization & Audit Logs</h2>
          <p class="text-xs text-slate-400 mt-1">Full audit trail of webhook payloads, commit AI decisions, and ClickUp API dispatches.</p>
        </div>
        <button id="btn-refresh-logs" class="px-3 py-1.5 bg-slate-800 text-slate-300 hover:text-white rounded-lg text-xs font-semibold">
          Refresh
        </button>
      </div>

      <div class="bg-slate-950/60 border border-slate-800 rounded-2xl overflow-hidden">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-900 border-b border-slate-800 text-slate-400 uppercase text-[10px] tracking-wider">
            <tr>
              <th class="px-4 py-3">Timestamp</th>
              <th class="px-4 py-3">Repository</th>
              <th class="px-4 py-3">Action</th>
              <th class="px-4 py-3">Status</th>
              <th class="px-4 py-3">Task ID</th>
              <th class="px-4 py-3">Duration</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-900">
            ${$.length>0?$.map(e=>{var n;return`
              <tr class="hover:bg-slate-900/50">
                <td class="px-4 py-3 text-slate-400 font-mono text-[11px]">${new Date(e.createdAt).toLocaleTimeString()}</td>
                <td class="px-4 py-3 font-semibold text-slate-300">${((n=e.repository)==null?void 0:n.fullName)||"-"}</td>
                <td class="px-4 py-3 font-mono text-indigo-400">${e.action}</td>
                <td class="px-4 py-3">
                  <span class="px-2 py-0.5 rounded text-[10px] font-bold ${e.status==="SUCCESS"?"bg-emerald-950 text-emerald-400":"bg-rose-950 text-rose-400"}">
                    ${e.status}
                  </span>
                </td>
                <td class="px-4 py-3 font-mono text-slate-300">${e.clickUpTaskId||"-"}</td>
                <td class="px-4 py-3 text-slate-500">${e.durationMs}ms</td>
              </tr>
            `}).join(""):`
              <tr>
                <td colspan="6" class="px-4 py-8 text-center text-slate-500">No sync logs recorded yet.</td>
              </tr>
            `}
          </tbody>
        </table>
      </div>
    </div>
  `}function D(){var e,n,s,a;return`
    <div class="max-w-2xl space-y-6">
      <div>
        <h2 class="text-xl font-bold text-white">System Settings</h2>
        <p class="text-xs text-slate-400 mt-1">Platform parameters, AI provider configuration, and security options.</p>
      </div>

      <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-6 space-y-4">
        <h3 class="text-base font-bold text-white">AI Provider Configuration</h3>
        
        <div class="space-y-3 text-xs">
          <div class="flex items-center justify-between p-3 bg-slate-900 rounded-xl">
            <div>
              <span class="font-semibold text-white block">Provider</span>
              <span class="text-slate-400 text-[11px]">OpenAI-compatible interface</span>
            </div>
            <span class="px-2 py-1 bg-brand-950 text-brand-300 rounded font-mono font-bold">${((e=l==null?void 0:l.ai)==null?void 0:e.provider)||"openai-compatible"}</span>
          </div>

          <div class="flex items-center justify-between p-3 bg-slate-900 rounded-xl">
            <div>
              <span class="font-semibold text-white block">Active Model</span>
              <span class="text-slate-400 text-[11px]">Configured via OPENAI_MODEL</span>
            </div>
            <span class="px-2 py-1 bg-slate-800 text-slate-300 rounded font-mono">${((n=l==null?void 0:l.ai)==null?void 0:n.model)||"gpt-4o-mini"}</span>
          </div>

          <div class="flex items-center justify-between p-3 bg-slate-900 rounded-xl">
            <div>
              <span class="font-semibold text-white block">API Key Status</span>
              <span class="text-slate-400 text-[11px]">Used for semantic reasoning & categorization</span>
            </div>
            <span class="px-2 py-1 rounded font-bold ${(s=l==null?void 0:l.ai)!=null&&s.hasApiKey?"bg-emerald-950 text-emerald-400":"bg-amber-950 text-amber-400"}">
              ${(a=l==null?void 0:l.ai)!=null&&a.hasApiKey?"Configured (Active)":"Deterministic Fallback Active"}
            </span>
          </div>
        </div>
      </div>

      <div class="bg-slate-950/60 border border-slate-800 rounded-2xl p-6 space-y-4">
        <h3 class="text-base font-bold text-white">Security & Redaction</h3>
        <p class="text-xs text-slate-400 leading-relaxed">
          Git-ClickUp Bridge automatically scans all diffs and commit messages for API keys, bearer tokens, AWS credentials, and environment passwords before passing context to AI engines.
        </p>
        <div class="p-3 bg-slate-900 rounded-xl text-xs text-emerald-400 font-semibold flex items-center gap-2">
          <span>🛡️</span> Zero-Leak Pre-Processing Filter Active
        </div>
      </div>
    </div>
  `}function b(e){return e?e.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"):""}function M(){document.querySelectorAll(".tab-btn").forEach(t=>{t.addEventListener("click",async r=>{const d=r.currentTarget.dataset.tab;d&&(v=d,v==="logs"&&await A(),v==="review"&&await f(),p())})});const e=document.getElementById("btn-quick-test");e&&e.addEventListener("click",async()=>{var t;e.innerText="Sending...";try{const r={ref:"refs/heads/main",repository:{full_name:((t=k[0])==null?void 0:t.fullName)||"gcb-developer/super-app",name:"super-app"},commits:[{id:"c0ffee"+Math.floor(Math.random()*9e5+1e5),message:"feat(auth): implement oauth2 refresh token rotation and revocation endpoints",author:{name:"Sarah Jenkins",email:"sarah@example.com"},url:"https://github.com/developer/app/commit/c0ffee",added:["src/auth/refresh.service.ts"],modified:["src/auth/auth.controller.ts"],removed:[]}]};await fetch(`${I}/webhooks/github`,{method:"POST",headers:{"Content-Type":"application/json","x-github-delivery":"del_"+Date.now(),"x-github-event":"push"},body:JSON.stringify(r)}),alert("Webhook sent! Waiting 2 seconds for AI analysis & task decision..."),setTimeout(async()=>{await T(),await f(),p()},2e3)}catch(r){alert("Webhook trigger error: "+r.message)}finally{e.innerText="🚀 Trigger Test Webhook"}});const n=document.getElementById("btn-add-repo")||document.getElementById("btn-add-repo-empty");n&&n.addEventListener("click",async()=>{const t=prompt("Enter GitHub repository full name (e.g. acme/payment-service):","acme/payment-service");if(!t)return;const r=prompt("Enter target ClickUp List ID (optional):","");try{await c("/repositories",{method:"POST",body:JSON.stringify({fullName:t,targetListId:r})}),await w(),p()}catch(d){alert("Failed to add repo: "+d.message)}}),document.querySelectorAll("[data-toggle-repo]").forEach(t=>{t.addEventListener("click",async r=>{const d=r.currentTarget.dataset.toggleRepo;d&&(await c(`/repositories/${d}/toggle`,{method:"PATCH"}),await w(),p())})}),document.querySelectorAll("[data-edit-repo]").forEach(t=>{t.addEventListener("click",async r=>{const d=r.currentTarget.dataset.editRepo;if(d){const x=prompt("Enter Target ClickUp List ID for this repository:","");if(x!==null){const u=confirm("Press OK for AUTOMATIC mode (auto-sync when confident), or CANCEL for REVIEW mode (manual approval required).")?"AUTOMATIC":"REVIEW";await c(`/repositories/${d}/config`,{method:"PATCH",body:JSON.stringify({targetListId:x,operatingMode:u})}),await w(),p()}}})}),document.querySelectorAll("[data-approve]").forEach(t=>{t.addEventListener("click",async r=>{const d=r.currentTarget.dataset.approve;if(d){r.currentTarget.innerText="Syncing...";try{await c(`/review/suggestions/${d}/approve`,{method:"POST",body:JSON.stringify({})}),await f(),await T(),p()}catch(x){alert("Sync error: "+x.message),p()}}})}),document.querySelectorAll("[data-reject]").forEach(t=>{t.addEventListener("click",async r=>{const d=r.currentTarget.dataset.reject;if(d){const x=prompt("Reason for rejection:","Not relevant for ClickUp");await c(`/review/suggestions/${d}/reject`,{method:"POST",body:JSON.stringify({reason:x})}),await f(),p()}})});const s=document.getElementById("btn-save-token");s&&s.addEventListener("click",async()=>{var d,x;const t=document.getElementById("clickup-token-input"),r=document.getElementById("clickup-status-msg");if(t!=null&&t.value)try{await c("/clickup/token",{method:"POST",body:JSON.stringify({token:t.value})});const u=await c("/clickup/verify");u.authenticated?(r&&(r.innerHTML=`<span class="text-emerald-400">✓ Connected as <strong>${(d=u.user)==null?void 0:d.username}</strong> (${(x=u.user)==null?void 0:x.email})</span>`),await S()):r&&(r.innerHTML='<span class="text-rose-400">✕ Token invalid or unauthorized.</span>')}catch(u){r&&(r.innerHTML=`<span class="text-rose-400">✕ Error: ${u.message}</span>`)}});const a=document.getElementById("btn-load-workspaces");a&&a.addEventListener("click",async()=>{const t=document.getElementById("workspaces-container");t&&(t.innerHTML="Fetching teams...");try{await L(),t&&(t.innerHTML=y.map(r=>`
            <div class="p-3 bg-slate-900 border border-slate-800 rounded-xl">
              <div class="flex items-center justify-between">
                <span class="font-bold text-white">${b(r.name)}</span>
                <span class="text-slate-500 font-mono text-[10px]">Team ID: ${r.id}</span>
              </div>
            </div>
          `).join(""))}catch(r){t&&(t.innerHTML=`<span class="text-rose-400">Failed: ${r.message}</span>`)}});const o=document.getElementById("btn-refresh-logs");o&&o.addEventListener("click",async()=>{await A(),p()})}R();
