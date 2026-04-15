/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { GoogleGenAI } from "@google/genai";
import { 
  Film, 
  Settings, 
  Play, 
  Download, 
  RefreshCw, 
  Clock, 
  Maximize, 
  Languages, 
  Zap, 
  Sparkles,
  ChevronRight,
  Loader2,
  Copy,
  Check,
  LogOut,
  ExternalLink,
  User as UserIcon,
  History,
  Trash2,
  ArrowLeft,
  Calendar,
  ShoppingBag,
  Upload,
  Image as ImageIcon,
  X,
  Layout
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from './lib/utils';
import { SYSTEM_PROMPT } from './constants';
import { auth, googleProvider, signInWithPopup, signOut, onAuthStateChanged, User, db } from './lib/firebase';
import { collection, addDoc, serverTimestamp, query, where, orderBy, onSnapshot, deleteDoc, doc } from 'firebase/firestore';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

interface UserSettings {
  theme: string;
  duration: number;
  aspect: '16:9' | '9:16';
  language: string;
  clipSeconds: number;
  styleTone: string;
  ageRating: 'G' | 'PG';
  visualEngine: string;
  seed: string;
  narratorTone: string;
}

const VISUAL_STYLES = [
  "Épico Cinematográfico",
  "Showcase de Produto (Shopee/E-commerce)",
  "Minimalista Moderno",
  "Fantasia Sombria",
  "Cyberpunk / Futurista",
  "Documentário Realista",
  "Anúncio Dinâmico / Comercial",
  "Estilo Pixar / Animação 3D",
  "Terror / Suspense Psicológico"
];

const NARRATOR_TONES = [
  "Masculina - Épica e Profunda",
  "Feminina - Calma e Inspiradora",
  "Masculina - Vendas Energética (Estilo Anúncio)",
  "Feminina - Vendas Persuasiva (Estilo Shopee)",
  "Masculina - Narrativa de Suspense",
  "Feminina - Corporativa e Profissional",
  "Masculina - Jovem e Descontraída",
  "Feminina - Doce e Acolhedora"
];

const SHOPEE_TEMPLATES = [
  {
    id: 'minimal',
    name: 'Minimalista Clean',
    description: 'Fundo branco infinito, sombras suaves, foco total no produto.',
    prompt: 'Minimalist clean studio setup, infinite white background, soft high-key lighting, professional product photography style, 8k resolution.'
  },
  {
    id: 'luxury',
    name: 'Luxo Premium',
    description: 'Cenário escuro com detalhes em dourado e mármore.',
    prompt: 'Luxury premium setting, dark marble surface, gold accents, dramatic rim lighting, elegant atmosphere, high-end jewelry/watch commercial style.'
  },
  {
    id: 'urban',
    name: 'Lifestyle Urbano',
    description: 'Ambiente de cidade moderna, luz natural de fim de tarde.',
    prompt: 'Modern urban lifestyle setting, concrete textures, bokeh city background, golden hour natural lighting, trendy and youthful vibe.'
  },
  {
    id: 'nature',
    name: 'Natureza Zen',
    description: 'Elementos orgânicos, madeira, plantas e luz suave.',
    prompt: 'Zen nature setting, light wood textures, lush green plants in background, soft dappled sunlight, organic and eco-friendly feel.'
  },
  {
    id: 'cyber',
    name: 'Cyberpunk Tech',
    description: 'Luzes neon, ambiente futurista e tecnológico.',
    prompt: 'Cyberpunk futuristic setting, vibrant neon lights (cyan and magenta), high-tech lab environment, dark reflective surfaces, cinematic sci-fi look.'
  }
];

export default function App() {
  const [settings, setSettings] = useState<UserSettings>({
    theme: 'HISTORIA DE DAVI E GOLIAS',
    duration: 1,
    aspect: '16:9',
    language: 'Portuguese',
    clipSeconds: 7,
    styleTone: 'épico',
    ageRating: 'PG',
    visualEngine: 'Unreal Engine 5 (Lumen/Nanite)',
    seed: 'random',
    narratorTone: 'épico e inspirador'
  });

  const [isGenerating, setIsGenerating] = useState(false);
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [storyboard, setStoryboard] = useState<string>('');
  const [script, setScript] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'storyboard' | 'script'>('storyboard');
  const [loadingMessage, setLoadingMessage] = useState('');
  const [user, setUser] = useState<User | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [showShopeeMode, setShowShopeeMode] = useState(false);
  const [projects, setProjects] = useState<any[]>([]);
  const [shopeeImage, setShopeeImage] = useState<string | null>(null);
  const [shopeeVideo, setShopeeVideo] = useState<string | null>(null);
  const [shopeeVideoMimeType, setShopeeVideoMimeType] = useState<string | null>(null);
  const [selectedShopeeTemplate, setSelectedShopeeTemplate] = useState(SHOPEE_TEMPLATES[0]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setProjects([]);
        setShowHistory(false);
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;

    const q = query(
      collection(db, 'storyboards'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const projectsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setProjects(projectsData);
    });

    return () => unsubscribe();
  }, [user]);

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error("Login error:", error);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const openInFlow = (prompt: string) => {
    // Flow AI dynamic redirection (example URL structure)
    const flowUrl = `https://flow.ai/create?prompt=${encodeURIComponent(prompt)}`;
    window.open(flowUrl, '_blank');
  };

  const loadProject = (project: any) => {
    setStoryboard(project.content);
    setSettings(project.settings);
    setScript(project.script || '');
    setActiveTab('storyboard');
    setShowHistory(false);
    if (project.settings.mode === 'shopee') {
      setShowShopeeMode(true);
      if (project.settings.shopeeTemplate) {
        const template = SHOPEE_TEMPLATES.find(t => t.id === project.settings.shopeeTemplate);
        if (template) setSelectedShopeeTemplate(template);
      }
    } else {
      setShowShopeeMode(false);
    }
  };

  const deleteProject = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!confirm('Tem certeza que deseja excluir este projeto?')) return;
    try {
      await deleteDoc(doc(db, 'storyboards', id));
    } catch (error) {
      console.error("Error deleting project:", error);
    }
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setShopeeImage(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleVideoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 20 * 1024 * 1024) { // 20MB limit for browser-side base64
        alert("O vídeo é muito grande. Por favor, escolha um vídeo de até 20MB.");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setShopeeVideo(reader.result as string);
        setShopeeVideoMimeType(file.type);
      };
      reader.readAsDataURL(file);
    }
  };

  const loadingMessages = [
    "Orquestrando a iluminação cinematográfica...",
    "Renderizando texturas PBR de alta fidelidade...",
    "Calculando profundidade de campo e paralaxe...",
    "Compondo a narrativa visual...",
    "Ajustando o tom épico da cena...",
    "Sincronizando movimentos de câmera...",
    "Finalizando o storyboard 3D..."
  ];

  useEffect(() => {
    if (isGenerating) {
      let i = 0;
      const interval = setInterval(() => {
        setLoadingMessage(loadingMessages[i % loadingMessages.length]);
        i++;
      }, 3000);
      return () => clearInterval(interval);
    }
  }, [isGenerating]);

  const handleGenerate = async () => {
    if (!settings.theme && !showShopeeMode) return;
    setIsGenerating(true);
    setStoryboard('');
    setScript('');
    setActiveTab('storyboard');
    setLoadingMessage(loadingMessages[0]);

    try {
      let prompt = "";
      let systemInstruction = SYSTEM_PROMPT;

      if (showShopeeMode) {
        prompt = `
          CRIE UM STORYBOARD DE VÍDEO DE VENDAS PARA SHOPEE.
          PRODUTO: ${settings.theme}
          CENÁRIO/TEMPLATE: ${selectedShopeeTemplate.name} - ${selectedShopeeTemplate.prompt}
          ESTILO: 3D High-end, PBR, iluminação cinematográfica.
          OBJETIVO: Venda direta, persuasivo, focado nos detalhes do produto.
          DURAÇÃO: ${settings.duration} minutos.
          ASPECTO: ${settings.aspect}.
          IDIOMA: ${settings.language}.

          ${shopeeVideo ? "IMPORTANTE: Use o vídeo enviado como REFERÊNCIA de estrutura, ritmo e estilo, mas aplique ao produto e cenário descritos acima. Não copie exatamente, use como inspiração para o roteiro." : ""}

          REGRAS:
          1. Separe em clipes de ${settings.clipSeconds} segundos.
          2. Cada clipe deve ter um PROMPT TÉCNICO PARA IA DE VÍDEO (Runway/Luma).
          3. Inclua descrições de movimentos de câmera (zoom in, pan, orbit).
          4. Adicione SFX (efeitos sonoros) sugeridos.
        `;
        systemInstruction = "Você é um especialista em marketing e criação de vídeos de e-commerce (Shopee/TikTok Ads). Siga o formato de storyboard cinematográfico 3D.";
      } else {
        prompt = `
CONFIGURAÇÕES_DO_USUÁRIO:
TEMA = (${settings.theme})
DURAÇÃO_MINUTOS = (${settings.duration})
ASPECTO = (${settings.aspect})
IDIOMA = (${settings.language})
CLIP_SEGUNDOS_ALVO = (${settings.clipSeconds})
ESTILO_TOM = (${settings.styleTone})
CLASSIFICAÇÃO_ETÁRIA = (${settings.ageRating})
MOTOR_VISUAL = (${settings.visualEngine})
SEMENTE = (${settings.seed})
        `;
      }

      const contents: any[] = [{ role: 'user', parts: [{ text: prompt }] }];

      if (showShopeeMode) {
        if (shopeeImage) {
          contents[0].parts.push({
            inlineData: {
              data: shopeeImage.split(',')[1],
              mimeType: 'image/jpeg'
            }
          });
        }
        if (shopeeVideo && shopeeVideoMimeType) {
          contents[0].parts.push({
            inlineData: {
              data: shopeeVideo.split(',')[1],
              mimeType: shopeeVideoMimeType
            }
          });
        }
      }

      const response = await ai.models.generateContent({
        model: "gemini-2.0-flash",
        contents,
        config: {
          systemInstruction,
          temperature: 0.8,
        },
      });

      const generatedText = response.text || 'Erro ao gerar storyboard.';
      setStoryboard(generatedText);

      // Auto-save to Firebase if user is logged in
      if (user) {
        try {
          await addDoc(collection(db, 'storyboards'), {
            userId: user.uid,
            theme: settings.theme || (showShopeeMode ? 'Shopee Ad' : 'Untitled'),
            content: generatedText,
            settings: {
              ...settings,
              mode: showShopeeMode ? 'shopee' : 'standard',
              shopeeTemplate: showShopeeMode ? selectedShopeeTemplate.id : null
            },
            createdAt: serverTimestamp()
          });
        } catch (saveError) {
          console.error("Error saving storyboard:", saveError);
        }
      }
    } catch (error) {
      console.error('Generation error:', error);
      setStoryboard('Ocorreu um erro ao gerar o storyboard. Verifique sua conexão e tente novamente.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenerateScript = async () => {
    if (!storyboard) return;
    setIsGeneratingScript(true);
    setLoadingMessage("Tecendo a narrativa e tons de voz...");
    
    try {
      const scriptPrompt = `
Com base no storyboard abaixo e no tema "${settings.theme}", crie um roteiro narrado cinematográfico.
O tom geral da narração deve ser: ${settings.narratorTone}.

REGRAS:
1. Divida exatamente pelas mesmas cenas do storyboard.
2. Para cada cena, forneça:
   - **🎙️ TOM_DA_VOZ**: Descrição detalhada do tom, ritmo e emoção para o narrador (seguindo o estilo ${settings.narratorTone}).
   - **📜 NARRAÇÃO**: O texto que será falado (em ${settings.language}).
3. A narração deve fluir naturalmente de uma cena para a outra, criando uma história coesa.
4. Lembre-se: a cena visual tem apenas sons ambiente (SFX), a narração é que conduz a alma da história.
5. Use Markdown limpo com emojis.

STORYBOARD:
${storyboard}
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3.1-pro-preview",
        contents: scriptPrompt,
        config: {
          systemInstruction: "Você é um roteirista sênior especializado em narração cinematográfica e direção de voz.",
          temperature: 0.7,
        },
      });

      setScript(response.text || 'Erro ao gerar roteiro.');
      setActiveTab('script');
    } catch (error) {
      console.error('Script generation error:', error);
      setScript('Erro ao gerar a narração. Tente novamente.');
    } finally {
      setIsGeneratingScript(false);
    }
  };

  const handleDownload = () => {
    const content = activeTab === 'storyboard' ? storyboard : script;
    const type = activeTab === 'storyboard' ? 'storyboard' : 'narracao';
    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${type}-${settings.theme.toLowerCase().replace(/\s+/g, '-')}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-[#050505] text-zinc-100 font-sans selection:bg-orange-500/30">
      {/* Background Glow */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-orange-900/10 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-900/10 blur-[120px] rounded-full" />
      </div>

      <header className="relative z-10 border-b border-zinc-800/50 bg-black/50 backdrop-blur-md sticky top-0">
        <div className="max-w-7xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 md:gap-3 shrink-0">
            <div className="w-8 h-8 md:w-10 md:h-10 bg-gradient-to-br from-orange-500 to-red-600 rounded-lg md:rounded-xl flex items-center justify-center shadow-lg shadow-orange-500/20">
              <Film className="w-5 h-5 md:w-6 md:h-6 text-white" />
            </div>
            <div className="hidden sm:block">
              <h1 className="text-sm md:text-lg font-bold tracking-tight bg-gradient-to-r from-white to-zinc-400 bg-clip-text text-transparent">
                Storyboard AI
              </h1>
              <p className="text-[8px] md:text-[10px] uppercase tracking-[0.2em] text-zinc-500 font-semibold">
                v1.0
              </p>
            </div>
          </div>
          
          <div className="flex items-center gap-2 md:gap-4 overflow-x-auto no-scrollbar py-1">
            {user && (
              <div className="flex bg-zinc-900 p-1 rounded-xl border border-zinc-800 shrink-0">
                <button 
                  onClick={() => {
                    setShowHistory(false);
                    setShowShopeeMode(false);
                  }}
                  className={cn(
                    "px-3 md:px-4 py-1.5 rounded-lg text-[10px] md:text-xs font-bold transition-all flex items-center gap-2",
                    (!showHistory && !showShopeeMode) ? "bg-zinc-800 text-white shadow-sm" : "text-zinc-500 hover:text-zinc-300"
                  )}
                >
                  <Layout className="w-3.5 h-3.5" />
                  <span className="hidden xs:block">Editor</span>
                </button>
                <button 
                  onClick={() => {
                    setShowHistory(false);
                    setShowShopeeMode(true);
                  }}
                  className={cn(
                    "px-3 md:px-4 py-1.5 rounded-lg text-[10px] md:text-xs font-bold transition-all flex items-center gap-2",
                    showShopeeMode ? "bg-orange-500 text-black shadow-sm" : "text-zinc-500 hover:text-zinc-300"
                  )}
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span className="hidden xs:block">Shopee</span>
                </button>
                <button 
                  onClick={() => {
                    setShowHistory(true);
                    setShowShopeeMode(false);
                  }}
                  className={cn(
                    "px-3 md:px-4 py-1.5 rounded-lg text-[10px] md:text-xs font-bold transition-all flex items-center gap-2",
                    showHistory ? "bg-zinc-800 text-white shadow-sm" : "text-zinc-500 hover:text-zinc-300"
                  )}
                >
                  <History className="w-3.5 h-3.5" />
                  <span className="hidden xs:block">Histórico</span>
                </button>
              </div>
            )}
            {user ? (
              <div className="flex items-center gap-2 md:gap-3 bg-zinc-900/50 border border-zinc-800 p-1 pr-2 md:pr-3 rounded-full shrink-0">
                {user.photoURL ? (
                  <img src={user.photoURL} alt={user.displayName || ''} className="w-6 h-6 md:w-8 md:h-8 rounded-full border border-zinc-700" referrerPolicy="no-referrer" />
                ) : (
                  <div className="w-6 h-6 md:w-8 md:h-8 rounded-full bg-zinc-800 flex items-center justify-center border border-zinc-700">
                    <UserIcon className="w-3 h-3 md:w-4 md:h-4 text-zinc-500" />
                  </div>
                )}
                <button onClick={handleLogout} className="p-1.5 text-zinc-500 hover:text-red-400 transition-colors">
                  <LogOut className="w-3.5 h-3.5 md:w-4 md:h-4" />
                </button>
              </div>
            ) : (
              <button 
                onClick={handleLogin}
                className="flex items-center gap-2 px-3 md:px-4 py-2 bg-white text-black rounded-lg text-[10px] md:text-xs font-bold hover:bg-zinc-200 transition-all shrink-0"
              >
                <img src="https://www.google.com/favicon.ico" className="w-3.5 h-3.5 md:w-4 md:h-4" alt="Google" />
                <span className="hidden xs:block">Entrar</span>
              </button>
            )}

            {storyboard && !isGenerating && (
              <div className="flex bg-zinc-900 p-1 rounded-xl border border-zinc-800 shrink-0">
                <button 
                  onClick={() => setActiveTab('storyboard')}
                  className={cn(
                    "px-3 md:px-4 py-1.5 rounded-lg text-[10px] md:text-xs font-bold transition-all",
                    activeTab === 'storyboard' ? "bg-zinc-800 text-white shadow-sm" : "text-zinc-500 hover:text-zinc-300"
                  )}
                >
                  Storyboard
                </button>
                <button 
                  onClick={() => {
                    if (script) setActiveTab('script');
                    else handleGenerateScript();
                  }}
                  disabled={isGeneratingScript}
                  className={cn(
                    "px-3 md:px-4 py-1.5 rounded-lg text-[10px] md:text-xs font-bold transition-all flex items-center gap-2",
                    activeTab === 'script' ? "bg-zinc-800 text-white shadow-sm" : "text-zinc-500 hover:text-zinc-300",
                    isGeneratingScript && "opacity-50"
                  )}
                >
                  {isGeneratingScript && <Loader2 className="w-3 h-3 animate-spin" />}
                  Narração
                </button>
              </div>
            )}
            {(storyboard || script) && (
              <button 
                onClick={handleDownload}
                className="hidden md:flex items-center gap-2 px-4 py-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg text-sm font-medium transition-all shrink-0"
              >
                <Download className="w-4 h-4" />
                Exportar
              </button>
            )}
            <button 
              onClick={handleGenerate}
              disabled={isGenerating || isGeneratingScript}
              className={cn(
                "flex items-center gap-2 px-4 md:px-6 py-2 rounded-lg text-[10px] md:text-sm font-bold transition-all shadow-lg shrink-0",
                (isGenerating || isGeneratingScript)
                  ? "bg-zinc-800 text-zinc-500 cursor-not-allowed" 
                  : "bg-orange-500 hover:bg-orange-400 text-black shadow-orange-500/20 active:scale-95"
              )}
            >
              {isGenerating ? <Loader2 className="w-3.5 h-3.5 md:w-4 md:h-4 animate-spin" /> : <Zap className="w-3.5 h-3.5 md:w-4 md:h-4 fill-current" />}
              <span className="hidden xs:block">{isGenerating ? 'Gerando...' : 'Gerar'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-4 md:px-6 py-6 md:py-8">
        <AnimatePresence mode="wait">
          {showHistory ? (
            <motion.div
              key="history"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <button 
                    onClick={() => setShowHistory(false)}
                    className="p-2 hover:bg-zinc-800 rounded-full transition-colors"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                  <h2 className="text-xl md:text-2xl font-bold">Meus Projetos</h2>
                </div>
                <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest">
                  {projects.length} Projetos Salvos
                </span>
              </div>

              {projects.length === 0 ? (
                <div className="bg-zinc-900/30 border border-dashed border-zinc-800 rounded-3xl p-20 text-center space-y-4">
                  <div className="w-16 h-16 bg-zinc-900 rounded-full flex items-center justify-center mx-auto border border-zinc-800">
                    <History className="w-8 h-8 text-zinc-700" />
                  </div>
                  <p className="text-zinc-500">Você ainda não tem projetos salvos.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {projects.map((project) => (
                    <motion.div
                      key={project.id}
                      layoutId={project.id}
                      onClick={() => loadProject(project)}
                      className="group bg-zinc-900/50 border border-zinc-800 hover:border-orange-500/50 rounded-2xl p-6 cursor-pointer transition-all hover:shadow-2xl hover:shadow-orange-500/5"
                    >
                      <div className="flex justify-between items-start mb-4">
                        <div className="p-2 bg-zinc-800 rounded-lg group-hover:bg-orange-500 group-hover:text-black transition-colors">
                          <Film className="w-5 h-5" />
                        </div>
                        <button 
                          onClick={(e) => deleteProject(e, project.id)}
                          className="p-2 text-zinc-600 hover:text-red-500 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <h3 className="font-bold text-lg mb-2 line-clamp-2 group-hover:text-orange-500 transition-colors">
                        {project.theme}
                      </h3>
                      <div className="flex flex-wrap gap-2 mb-4">
                        <span className="px-2 py-0.5 bg-zinc-800 rounded text-[10px] font-bold uppercase text-zinc-500">
                          {project.settings.styleTone}
                        </span>
                        <span className="px-2 py-0.5 bg-zinc-800 rounded text-[10px] font-bold uppercase text-zinc-500">
                          {project.settings.aspect}
                        </span>
                      </div>
                      <div className="flex items-center justify-between mt-auto pt-4 border-t border-zinc-800">
                        <div className="flex items-center gap-2 text-zinc-500">
                          <Calendar className="w-3 h-3" />
                          <span className="text-[10px]">
                            {project.createdAt?.toDate().toLocaleDateString()}
                          </span>
                        </div>
                        <ChevronRight className="w-4 h-4 text-zinc-700 group-hover:text-orange-500 transition-colors" />
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}
            </motion.div>
          ) : showShopeeMode ? (
            <motion.div
              key="shopee"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="grid grid-cols-1 lg:grid-cols-[400px_1fr] gap-6 md:gap-8"
            >
              <aside className="space-y-6 order-2 lg:order-1">
                <div className="bg-zinc-900/50 border border-zinc-800/50 rounded-2xl md:rounded-3xl p-6 md:p-8 backdrop-blur-sm space-y-6 md:space-y-8">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-orange-500 rounded-xl">
                      <ShoppingBag className="w-5 h-5 text-black" />
                    </div>
                    <div>
                      <h2 className="text-lg md:text-xl font-bold">Shopee Ads Mode</h2>
                      <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-bold">Vendas de Alta Conversão</p>
                    </div>
                  </div>

                  <div className="space-y-6">
                    {/* Image Upload */}
                    <div className="space-y-3">
                      <label className="text-xs font-bold text-zinc-400 uppercase tracking-widest">Imagem do Produto</label>
                      <div 
                        onClick={() => document.getElementById('shopee-upload')?.click()}
                        className="relative group cursor-pointer"
                      >
                        <input 
                          id="shopee-upload"
                          type="file" 
                          accept="image/*" 
                          className="hidden" 
                          onChange={handleImageUpload}
                        />
                        {shopeeImage ? (
                          <div className="relative aspect-video rounded-2xl overflow-hidden border-2 border-orange-500/50 group-hover:border-orange-500 transition-all">
                            <img src={shopeeImage} alt="Preview" className="w-full h-full object-cover" />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all">
                              <p className="text-white text-xs font-bold uppercase tracking-widest">Trocar Imagem</p>
                            </div>
                            <button 
                              onClick={(e) => {
                                e.stopPropagation();
                                setShopeeImage(null);
                              }}
                              className="absolute top-2 right-2 p-1.5 bg-black/60 hover:bg-red-500 rounded-full text-white transition-all"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="aspect-video rounded-2xl border-2 border-dashed border-zinc-800 hover:border-orange-500/50 hover:bg-orange-500/5 flex flex-col items-center justify-center gap-3 transition-all">
                            <div className="p-3 bg-zinc-900 rounded-full">
                              <ImageIcon className="w-6 h-6 text-zinc-600" />
                            </div>
                            <p className="text-xs text-zinc-500 font-medium text-center px-4">Foto do seu produto</p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Video Reference Upload */}
                    <div className="space-y-3">
                      <label className="text-xs font-bold text-zinc-400 uppercase tracking-widest">Vídeo de Referência (Opcional)</label>
                      <div 
                        onClick={() => document.getElementById('shopee-video-upload')?.click()}
                        className="relative group cursor-pointer"
                      >
                        <input 
                          id="shopee-video-upload"
                          type="file" 
                          accept="video/*" 
                          className="hidden" 
                          onChange={handleVideoUpload}
                        />
                        {shopeeVideo ? (
                          <div className="relative aspect-video rounded-2xl overflow-hidden border-2 border-orange-500/50 group-hover:border-orange-500 transition-all bg-black">
                            <video src={shopeeVideo} className="w-full h-full object-contain" />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all">
                              <p className="text-white text-xs font-bold uppercase tracking-widest">Trocar Vídeo</p>
                            </div>
                            <button 
                              onClick={(e) => {
                                e.stopPropagation();
                                setShopeeVideo(null);
                                setShopeeVideoMimeType(null);
                              }}
                              className="absolute top-2 right-2 p-1.5 bg-black/60 hover:bg-red-500 rounded-full text-white transition-all"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <div className="aspect-video rounded-2xl border-2 border-dashed border-zinc-800 hover:border-orange-500/50 hover:bg-orange-500/5 flex flex-col items-center justify-center gap-3 transition-all">
                            <div className="p-3 bg-zinc-900 rounded-full">
                              <Film className="w-6 h-6 text-zinc-600" />
                            </div>
                            <p className="text-xs text-zinc-500 font-medium text-center px-4">Vídeo para a IA se inspirar</p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Product Description */}
                    <div className="space-y-3">
                      <label className="text-xs font-bold text-zinc-400 uppercase tracking-widest">Nome/Descrição do Produto</label>
                      <input 
                        type="text"
                        value={settings.theme}
                        onChange={(e) => setSettings({...settings, theme: e.target.value})}
                        className="w-full bg-black border border-zinc-800 rounded-xl p-4 text-sm focus:border-orange-500 outline-none transition-all"
                        placeholder="Ex: Smartwatch Ultra Series 8"
                      />
                    </div>

                    {/* Templates */}
                    <div className="space-y-3">
                      <label className="text-xs font-bold text-zinc-400 uppercase tracking-widest text-center block">Escolha um Cenário</label>
                      <div className="grid grid-cols-1 gap-3">
                        {SHOPEE_TEMPLATES.map((template) => (
                          <button
                            key={template.id}
                            onClick={() => setSelectedShopeeTemplate(template)}
                            className={cn(
                              "flex items-start gap-4 p-4 rounded-2xl border transition-all text-left",
                              selectedShopeeTemplate.id === template.id 
                                ? "bg-orange-500/10 border-orange-500 shadow-lg shadow-orange-500/5" 
                                : "bg-black border-zinc-800 hover:border-zinc-700"
                            )}
                          >
                            <div className={cn(
                              "p-2 rounded-lg shrink-0",
                              selectedShopeeTemplate.id === template.id ? "bg-orange-500 text-black" : "bg-zinc-900 text-zinc-500"
                            )}>
                              <ImageIcon className="w-4 h-4" />
                            </div>
                            <div>
                              <p className={cn(
                                "text-sm font-bold",
                                selectedShopeeTemplate.id === template.id ? "text-orange-500" : "text-white"
                              )}>{template.name}</p>
                              <p className="text-[10px] text-zinc-500 mt-1 leading-relaxed">{template.description}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </aside>

              <div className="flex flex-col h-full order-1 lg:order-2">
                {/* Output Area - Reusing the same structure as standard mode */}
                <div className="flex-1 min-h-[400px] md:min-h-[600px]">
                  <AnimatePresence mode="wait">
                    {!storyboard && !isGenerating ? (
                      <div className="h-full flex flex-col items-center justify-center text-center space-y-6 bg-zinc-900/20 border border-dashed border-zinc-800 rounded-2xl md:rounded-3xl p-8 md:p-12">
                        <div className="w-16 h-16 md:w-20 md:h-20 bg-zinc-900 rounded-full flex items-center justify-center border border-zinc-800">
                          <ShoppingBag className="w-6 h-6 md:w-8 md:h-8 text-zinc-700" />
                        </div>
                        <div className="max-w-md">
                          <h3 className="text-lg md:text-xl font-bold text-zinc-200 mb-2">Pronto para Vender</h3>
                          <p className="text-zinc-500 text-xs md:text-sm leading-relaxed">
                            Selecione um cenário, adicione a foto do seu produto e gere um storyboard otimizado para conversão.
                          </p>
                          <button 
                            onClick={handleGenerate}
                            className="mt-6 md:mt-8 px-6 md:px-8 py-3 bg-orange-500 hover:bg-orange-400 text-black rounded-xl font-bold transition-all shadow-xl shadow-orange-500/20 text-sm"
                          >
                            Iniciar Criação
                          </button>
                        </div>
                      </div>
                    ) : isGenerating ? (
                      <div className="h-full flex flex-col items-center justify-center space-y-8 bg-black border border-zinc-800 rounded-2xl md:rounded-3xl p-8 md:p-12">
                        <Loader2 className="w-12 h-12 md:w-16 md:h-16 text-orange-500 animate-spin" />
                        <div className="text-center">
                          <h3 className="text-base md:text-lg font-bold text-white">{loadingMessage}</h3>
                          <p className="text-zinc-500 text-[10px] uppercase tracking-widest mt-2">Otimizando para Conversão</p>
                        </div>
                      </div>
                    ) : (
                      <div className="h-full bg-zinc-900/30 border border-zinc-800 rounded-2xl md:rounded-3xl overflow-hidden flex flex-col">
                        <div className="p-4 border-b border-zinc-800 bg-black/40 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-orange-500 animate-pulse" />
                            <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">Ads Storyboard</span>
                          </div>
                          <div className="flex items-center gap-2">
                            {storyboard && (
                              <div className="flex bg-zinc-900 p-0.5 rounded-lg border border-zinc-800">
                                <button 
                                  onClick={() => setActiveTab('storyboard')}
                                  className={cn(
                                    "px-3 py-1 rounded-md text-[10px] font-bold transition-all",
                                    activeTab === 'storyboard' ? "bg-zinc-800 text-white" : "text-zinc-500"
                                  )}
                                >
                                  Storyboard
                                </button>
                                <button 
                                  onClick={() => {
                                    if (script) setActiveTab('script');
                                    else handleGenerateScript();
                                  }}
                                  disabled={isGeneratingScript}
                                  className={cn(
                                    "px-3 py-1 rounded-md text-[10px] font-bold transition-all flex items-center gap-1",
                                    activeTab === 'script' ? "bg-zinc-800 text-white" : "text-zinc-500"
                                  )}
                                >
                                  {isGeneratingScript && <Loader2 className="w-2.5 h-2.5 animate-spin" />}
                                  Narração
                                </button>
                              </div>
                            )}
                            <button 
                              onClick={handleGenerate}
                              className="p-2 text-zinc-500 hover:text-orange-500 transition-colors"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4 md:p-8 custom-scrollbar">
                          <div className="prose prose-invert prose-orange max-w-none prose-sm md:prose-base">
                            <ReactMarkdown remarkPlugins={[remarkGfm]}>
                              {activeTab === 'storyboard' ? storyboard : script}
                            </ReactMarkdown>
                          </div>
                        </div>
                        <div className="p-4 border-t border-zinc-800 bg-black/40 flex items-center justify-between gap-4">
                          <button 
                            onClick={handleDownload}
                            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl text-xs font-bold transition-all"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Baixar MD
                          </button>
                          <button 
                            onClick={() => copyToClipboard(activeTab === 'storyboard' ? storyboard : script, 'output')}
                            className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-orange-500 hover:bg-orange-400 text-black rounded-xl text-xs font-bold transition-all"
                          >
                            {copiedId === 'output' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedId === 'output' ? 'Copiado' : 'Copiar'}
                          </button>
                        </div>
                      </div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="editor"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-8"
            >
              <aside className="space-y-6 order-2 lg:order-1">
                <div className="bg-zinc-900/50 border border-zinc-800/50 rounded-2xl md:rounded-3xl p-6 md:p-8 backdrop-blur-sm space-y-6 md:space-y-8">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-zinc-800 rounded-xl">
                      <Settings className="w-5 h-5 text-orange-500" />
                    </div>
                    <div>
                      <h2 className="text-lg md:text-xl font-bold">Configurações</h2>
                      <p className="text-[10px] text-zinc-500 uppercase tracking-widest font-bold">Personalize sua IA</p>
                    </div>
                  </div>

                  <div className="space-y-5">
                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">Tema da História</label>
                      <textarea 
                        value={settings.theme}
                        onChange={(e) => setSettings({...settings, theme: e.target.value})}
                        className="w-full bg-black border border-zinc-800 rounded-xl p-3 text-sm focus:border-orange-500/50 focus:ring-1 focus:ring-orange-500/20 outline-none transition-all min-h-[100px] resize-none"
                        placeholder="Ex: Uma batalha espacial épica..."
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">Duração (Min)</label>
                        <div className="relative">
                          <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-600" />
                          <input 
                            type="number"
                            value={settings.duration}
                            onChange={(e) => setSettings({...settings, duration: Number(e.target.value)})}
                            className="w-full bg-black border border-zinc-800 rounded-xl py-2 pl-10 pr-3 text-sm outline-none focus:border-orange-500/50 transition-all"
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">Aspecto</label>
                        <div className="relative">
                          <Maximize className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-600" />
                          <select 
                            value={settings.aspect}
                            onChange={(e) => setSettings({...settings, aspect: e.target.value as any})}
                            className="w-full bg-black border border-zinc-800 rounded-xl py-2 pl-10 pr-3 text-sm outline-none focus:border-orange-500/50 transition-all appearance-none"
                          >
                            <option value="16:9">16:9 (Widescreen)</option>
                            <option value="9:16">9:16 (Vertical)</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">Idioma de Saída</label>
                      <div className="relative">
                        <Languages className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-600" />
                        <select 
                          value={settings.language}
                          onChange={(e) => setSettings({...settings, language: e.target.value})}
                          className="w-full bg-black border border-zinc-800 rounded-xl py-2 pl-10 pr-3 text-sm outline-none focus:border-orange-500/50 transition-all appearance-none"
                        >
                          <option value="Portuguese">Português</option>
                          <option value="English">English</option>
                          <option value="Spanish">Español</option>
                          <option value="French">Français</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">Segundos por Clip</label>
                        <span className="text-xs font-mono text-orange-500">{settings.clipSeconds}s</span>
                      </div>
                      <input 
                        type="range"
                        min="5"
                        max="15"
                        value={settings.clipSeconds}
                        onChange={(e) => setSettings({...settings, clipSeconds: Number(e.target.value)})}
                        className="w-full accent-orange-500"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">Estilo & Tom Visual</label>
                      <select 
                        value={settings.styleTone}
                        onChange={(e) => setSettings({...settings, styleTone: e.target.value})}
                        className="w-full bg-black border border-zinc-800 rounded-xl py-2 px-3 text-sm outline-none focus:border-orange-500/50 transition-all appearance-none"
                      >
                        {VISUAL_STYLES.map(style => (
                          <option key={style} value={style}>{style}</option>
                        ))}
                        <option value="custom">Outro (Personalizado)...</option>
                      </select>
                      {settings.styleTone === 'custom' && (
                        <input 
                          type="text"
                          onChange={(e) => setSettings({...settings, styleTone: e.target.value})}
                          className="w-full mt-2 bg-black border border-zinc-800 rounded-xl py-2 px-3 text-sm outline-none focus:border-orange-500/50 transition-all"
                          placeholder="Descreva o estilo visual..."
                        />
                      )}
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">Tom da Narração</label>
                      <select 
                        value={settings.narratorTone}
                        onChange={(e) => setSettings({...settings, narratorTone: e.target.value})}
                        className="w-full bg-black border border-zinc-800 rounded-xl py-2 px-3 text-sm outline-none focus:border-orange-500/50 transition-all appearance-none"
                      >
                        {NARRATOR_TONES.map(tone => (
                          <option key={tone} value={tone}>{tone}</option>
                        ))}
                        <option value="custom">Outro (Personalizado)...</option>
                      </select>
                      {settings.narratorTone === 'custom' && (
                        <input 
                          type="text"
                          onChange={(e) => setSettings({...settings, narratorTone: e.target.value})}
                          className="w-full mt-2 bg-black border border-zinc-800 rounded-xl py-2 px-3 text-sm outline-none focus:border-orange-500/50 transition-all"
                          placeholder="Descreva o tom da voz..."
                        />
                      )}
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-semibold text-zinc-500 uppercase tracking-wide">Motor Visual</label>
                      <input 
                        type="text"
                        value={settings.visualEngine}
                        onChange={(e) => setSettings({...settings, visualEngine: e.target.value})}
                        className="w-full bg-black border border-zinc-800 rounded-xl py-2 px-3 text-sm outline-none focus:border-orange-500/50 transition-all"
                      />
                    </div>
                  </div>
                </div>

                <div className="bg-orange-500/5 border border-orange-500/20 rounded-2xl p-4">
                  <div className="flex gap-3">
                    <Sparkles className="w-5 h-5 text-orange-500 shrink-0" />
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      Este gerador cria prompts otimizados para ferramentas como <span className="text-orange-200">Runway Gen-3</span>, <span className="text-orange-200">Luma Dream Machine</span> e <span className="text-orange-200">Kling AI</span>.
                    </p>
                  </div>
                </div>
              </aside>

              <div className="flex flex-col h-full order-1 lg:order-2">
                {/* Output Area */}
                <div className="flex-1 min-h-[400px] md:min-h-[600px]">
                <AnimatePresence mode="wait">
                  {!storyboard && !isGenerating && !isGeneratingScript ? (
                      <motion.div 
                        key="empty"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -20 }}
                        className="flex-1 flex flex-col items-center justify-center text-center space-y-6 bg-zinc-900/20 border border-dashed border-zinc-800 rounded-2xl md:rounded-3xl p-8 md:p-12"
                      >
                        <div className="w-16 h-16 md:w-20 md:h-20 bg-zinc-900 rounded-full flex items-center justify-center border border-zinc-800">
                          <Play className="w-6 h-6 md:w-8 md:h-8 text-zinc-700 fill-current" />
                        </div>
                        <div className="max-w-md">
                          <h3 className="text-lg md:text-xl font-bold text-zinc-200 mb-2">Pronto para a Ação</h3>
                          <p className="text-zinc-500 text-xs md:text-sm leading-relaxed">
                            Configure seu tema e clique em "Gerar" para criar uma sequência cinematográfica completa com prompts técnicos de IA.
                          </p>
                        </div>
                      </motion.div>
                  ) : (isGenerating || isGeneratingScript) ? (
                    <motion.div 
                      key="loading"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="flex-1 flex flex-col items-center justify-center space-y-8 bg-black border border-zinc-800 rounded-2xl md:rounded-3xl p-8 md:p-12 overflow-hidden relative"
                    >
                      <div className="absolute inset-0 opacity-20">
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] md:w-[500px] h-[300px] md:h-[500px] bg-orange-500/20 blur-[60px] md:blur-[100px] rounded-full animate-pulse" />
                      </div>
                      
                      <div className="relative">
                        <Loader2 className="w-12 h-12 md:w-16 md:h-16 text-orange-500 animate-spin" />
                        <div className="absolute inset-0 blur-xl bg-orange-500/20 animate-pulse" />
                      </div>
                      
                      <div className="text-center space-y-2 relative">
                        <h3 className="text-base md:text-lg font-bold tracking-tight text-white">{loadingMessage}</h3>
                        <p className="text-zinc-500 text-[10px] uppercase tracking-[0.3em]">Processamento Neural em Curso</p>
                      </div>

                      <div className="w-48 md:w-64 h-1 bg-zinc-900 rounded-full overflow-hidden relative">
                        <motion.div 
                          className="absolute inset-y-0 left-0 bg-orange-500"
                          initial={{ width: "0%" }}
                          animate={{ width: "100%" }}
                          transition={{ duration: 15, ease: "linear" }}
                        />
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div 
                      key="content"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="flex-1 bg-zinc-900/30 border border-zinc-800 rounded-2xl md:rounded-3xl overflow-hidden flex flex-col"
                    >
                      <div className="p-4 border-b border-zinc-800 bg-black/40 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                          <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
                            {activeTab === 'storyboard' ? 'Storyboard Gerado' : 'Narração Gerada'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button 
                            onClick={activeTab === 'storyboard' ? handleGenerate : handleGenerateScript}
                            className="p-2 text-zinc-500 hover:text-orange-500 transition-colors"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      
                      <div className="flex-1 overflow-y-auto p-4 md:p-8 custom-scrollbar">
                        <div className="prose prose-invert prose-orange max-w-none prose-sm md:prose-base">
                          <ReactMarkdown 
                            remarkPlugins={[remarkGfm]}
                            components={{
                              h2: ({node, ...props}) => (
                                <div className="flex items-center gap-3 mt-12 mb-6 first:mt-0">
                                  <div className="h-px flex-1 bg-zinc-800" />
                                  <h2 {...props} className="text-orange-500 text-sm font-black uppercase tracking-[0.3em] m-0" />
                                  <div className="h-px flex-1 bg-zinc-800" />
                                </div>
                              ),
                              code: ({node, inline, className, children, ...props}: any) => {
                                const content = String(children).replace(/\n$/, '');
                                if (inline) return <code className="bg-zinc-800 px-1 rounded text-orange-400">{children}</code>;
                                
                                const id = content.substring(0, 20);
                                return (
                                  <div className="relative group my-6">
                                    <div className="absolute right-3 top-3 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                      <button 
                                        onClick={() => copyToClipboard(content, id)}
                                        className="p-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg border border-zinc-700 text-zinc-400 hover:text-white transition-all flex items-center gap-2 text-[10px] font-bold uppercase"
                                      >
                                        {copiedId === id ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />}
                                        {copiedId === id ? 'Copiado' : 'Copiar'}
                                      </button>
                                      <button 
                                        onClick={() => openInFlow(content)}
                                        className="p-2 bg-orange-500 hover:bg-orange-400 rounded-lg text-black transition-all flex items-center gap-2 text-[10px] font-bold uppercase"
                                      >
                                        <ExternalLink className="w-3 h-3" />
                                        Abrir no Flow
                                      </button>
                                    </div>
                                    <pre className="bg-black/50 border border-zinc-800 rounded-2xl p-6 overflow-x-auto text-xs font-mono text-zinc-400 leading-relaxed">
                                      {children}
                                    </pre>
                                  </div>
                                );
                              },
                              hr: () => <div className="my-12 border-t border-zinc-800/50" />,
                              p: ({node, ...props}) => <p {...props} className="text-zinc-300 leading-relaxed mb-4" />,
                              strong: ({node, ...props}) => <strong {...props} className="text-white font-bold" />
                            }}
                          >
                            {activeTab === 'storyboard' ? storyboard : script}
                          </ReactMarkdown>
                        </div>
                      </div>
                      <div className="p-4 border-t border-zinc-800 bg-black/40 flex items-center justify-between gap-4">
                        <button 
                          onClick={handleDownload}
                          className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl text-xs font-bold transition-all"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Baixar MD
                        </button>
                        <button 
                          onClick={() => copyToClipboard(activeTab === 'storyboard' ? storyboard : script, 'output')}
                          className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-orange-500 hover:bg-orange-400 text-black rounded-xl text-xs font-bold transition-all"
                        >
                          {copiedId === 'output' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedId === 'output' ? 'Copiado' : 'Copiar'}
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      </main>

      <footer className="relative z-10 border-t border-zinc-800/50 py-8 mt-12">
        <div className="max-w-7xl mx-auto px-4 md:px-6 flex flex-col md:flex-row items-center justify-between gap-6 md:gap-4">
          <p className="text-zinc-500 text-[10px] md:text-xs text-center md:text-left">
            © 2026 AI 3D Storyboard Engine. Powered by Gemini 3.1 Pro.
          </p>
          <div className="flex items-center gap-4 md:gap-6">
            <a href="#" className="text-zinc-500 hover:text-white text-[9px] md:text-[10px] uppercase tracking-widest transition-colors">Documentação</a>
            <a href="#" className="text-zinc-500 hover:text-white text-[9px] md:text-[10px] uppercase tracking-widest transition-colors">API</a>
            <a href="#" className="text-zinc-500 hover:text-white text-[9px] md:text-[10px] uppercase tracking-widest transition-colors">Suporte</a>
          </div>
        </div>
      </footer>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #27272a;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #3f3f46;
        }
      `}</style>
    </div>
  );
}
