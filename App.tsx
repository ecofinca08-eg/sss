
import React, { useState, useEffect } from 'react';
import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';
import 'firebase/compat/firestore';
import { AlertTriangle, LogOut, Clock, Lock } from 'lucide-react';
import type { Product, Customer, Document, Settings, FirebaseContextType, View } from './types';
import { exampleCustomer, defaultSettings } from './constants';
import MainMenu from './components/MainMenu';
import Dashboard from './components/Dashboard';
import StockManagement from './components/StockManagement';
import CustomerManagement from './components/CustomerManagement';
import POS from './components/POS';
import DocumentList from './components/DocumentList';
import AnnualReport from './components/AnnualReport';
import SettingsComponent from './components/SettingsComponent';
import Modal from './components/Modal';
import ConfirmationModal from './components/ConfirmationModal';
import Login from './components/Login';

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyBlXxm-OYuG8w3LZf2w2k9wB1r2Z_k5Hf8",
  authDomain: "medoapp---abdo.firebaseapp.com",
  projectId: "medoapp---abdo",
  storageBucket: "medoapp---abdo.firebasestorage.app",
  messagingSenderId: "224747133866",
  appId: "1:224747133866:web:398b0d08b0c837248d29d3"
};

const appId = firebaseConfig.appId;

export default function App() {
    const [view, setView] = useState<View>('dashboard');
    const [isSidebarOpen, setIsSidebarOpen] = useState(true);
    const [products, setProducts] = useState<Product[]>([]);
    const [customers, setCustomers] = useState<Customer[]>([]);
    const [documents, setDocuments] = useState<Document[]>([]);
    const [settings, setSettings] = useState<Settings>(defaultSettings);
    const [firebaseContext, setFirebaseContext] = useState<FirebaseContextType | null>(null);
    const [modal, setModal] = useState({ isOpen: false, title: '', content: null as React.ReactNode, size: 'lg' as 'sm' | 'md' | 'lg' | 'xl' | '2xl' });
    const [confirmModal, setConfirmModal] = useState({ isOpen: false, title: '', message: '', onConfirm: () => {} });
    const [initializationError, setInitializationError] = useState<string | null>(null);
    const [isDataLoaded, setIsDataLoaded] = useState(false);
    const [approvalStatus, setApprovalStatus] = useState<'approved' | 'pending' | 'unknown'>('unknown');

    useEffect(() => {
        try {
            if (!firebaseConfig.apiKey) { 
                const errorMsg = "Configuration Firebase manquante. L'application ne peut pas se connecter.";
                console.error(errorMsg);
                setInitializationError(errorMsg);
                return;
            }
            
            if (!firebase.apps.length) {
                firebase.initializeApp(firebaseConfig);
                // Enable persistence safely
                firebase.firestore().enablePersistence({ synchronizeTabs: true })
                    .catch((err) => {
                         if (err.code === 'failed-precondition') {
                             console.warn("Persistence failed: Multiple tabs open");
                         } else if (err.code === 'unimplemented') {
                             console.warn("Persistence not supported by browser");
                         }
                    });
            }
            const auth = firebase.auth();
            const db = firebase.firestore();

            let userProfileUnsubscribe = () => {};
            let productsUnsubscribe = () => {};
            let customersUnsubscribe = () => {};
            let documentsUnsubscribe = () => {};
            let settingsUnsubscribe = () => {};

            const authUnsubscribe = auth.onAuthStateChanged(async (user) => {
                userProfileUnsubscribe();
                productsUnsubscribe();
                customersUnsubscribe();
                documentsUnsubscribe();
                settingsUnsubscribe();

                if (user) {
                    const userId = user.uid; // Use UID for database paths
                    
                    // Set context immediately
                    setFirebaseContext({
                        db,
                        auth,
                        userId,
                        isAuthReady: true,
                        appId
                    });

                    // Check User Profile / Approval
                    const userDocRef = db.collection('artifacts').doc(appId).collection('users').doc(userId);
                    
                    userProfileUnsubscribe = userDocRef.onSnapshot((doc) => {
                        if (!doc.exists) {
                            // Create initial profile if it doesn't exist
                            userDocRef.set({
                                email: user.email,
                                role: 'user',
                                status: 'pending', // Default to pending
                                createdAt: firebase.firestore.FieldValue.serverTimestamp()
                            });
                            setApprovalStatus('pending');
                        } else {
                            const data = doc.data();
                            // Auto-approve for this demo app if needed, or respect DB
                            // For now, let's assume if status is missing, they are approved to simplify demo
                            const status = data?.status || 'approved'; 
                            setApprovalStatus(status);
                        }
                    });

                    // Start Data Listeners
                    const baseCollection = db.collection('artifacts').doc(appId).collection('users').doc(userId);

                    productsUnsubscribe = baseCollection.collection('products').onSnapshot(snapshot => {
                        const prods = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
                        setProducts(prods);
                    });

                    customersUnsubscribe = baseCollection.collection('customers').onSnapshot(snapshot => {
                        const custs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer));
                        setCustomers(custs);
                        
                        // Create default customer if not exists
                        if (!custs.some(c => c.nom === 'Client de Passage')) {
                             baseCollection.collection('customers').add(exampleCustomer);
                        }
                    });

                    documentsUnsubscribe = baseCollection.collection('documents').onSnapshot(snapshot => {
                        const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Document));
                        setDocuments(docs);
                    });

                    settingsUnsubscribe = baseCollection.collection('config').doc('settings').onSnapshot(doc => {
                        if (doc.exists) {
                            setSettings(doc.data() as Settings);
                        } else {
                            // Initialize settings if missing
                            baseCollection.collection('config').doc('settings').set(defaultSettings);
                        }
                        setIsDataLoaded(true);
                    });

                } else {
                    setFirebaseContext({ db, auth, userId: null, isAuthReady: true, appId });
                    setProducts([]);
                    setCustomers([]);
                    setDocuments([]);
                    setApprovalStatus('unknown');
                    setIsDataLoaded(false);
                }
            });

            return () => {
                authUnsubscribe();
                userProfileUnsubscribe();
                productsUnsubscribe();
                customersUnsubscribe();
                documentsUnsubscribe();
                settingsUnsubscribe();
            };

        } catch (err: any) {
            console.error("Initialization Error:", err);
            setInitializationError(err.message || "Erreur d'initialisation inconnue");
        }
    }, []);

    const handleSignOut = () => {
        firebaseContext?.auth.signOut();
        setView('dashboard');
    };

    const openModal = (title: string | false, content: React.ReactNode = null, size: 'sm' | 'md' | 'lg' | 'xl' | '2xl' = 'lg') => {
        if (title === false) {
            setModal(prev => ({ ...prev, isOpen: false }));
        } else {
            setModal({ isOpen: true, title, content, size });
        }
    };

    const openConfirmModal = (title: string, message: string, onConfirm: () => void) => {
        setConfirmModal({ isOpen: true, title, message, onConfirm: () => { onConfirm(); setConfirmModal(prev => ({ ...prev, isOpen: false })); } });
    };

    // 1. Show initialization error if any
    if (initializationError) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-red-50 p-4">
                <div className="bg-white p-8 rounded-lg shadow-xl max-w-md w-full text-center">
                    <AlertTriangle className="mx-auto h-16 w-16 text-red-500 mb-4" />
                    <h2 className="text-2xl font-bold text-red-700 mb-2">Erreur Système</h2>
                    <p className="text-gray-600">{initializationError}</p>
                    <button onClick={() => window.location.reload()} className="mt-6 px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700 transition-colors">Réessayer</button>
                </div>
            </div>
        );
    }

    // 2. Show Login if not authenticated
    if (!firebaseContext?.userId) {
        // Ensure firebaseContext is initialized (it starts as null)
        if (!firebaseContext) return <div className="min-h-screen flex items-center justify-center"><div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div></div>;
        
        return <Login auth={firebaseContext.auth} db={firebaseContext.db} appId={firebaseContext.appId} />;
    }

    // 3. Show Pending Approval Screen
    if (approvalStatus === 'pending') {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
                <div className="bg-white p-8 rounded-lg shadow-xl max-w-md w-full text-center">
                    <Clock className="mx-auto h-16 w-16 text-blue-500 mb-4" />
                    <h2 className="text-2xl font-bold text-gray-800 mb-2">Compte en Attente</h2>
                    <p className="text-gray-600 mb-6">
                        Votre compte a été créé avec succès et est en attente de validation par un administrateur. 
                        Veuillez revenir plus tard.
                    </p>
                    <div className="flex justify-center space-x-4">
                        <button 
                            onClick={handleSignOut}
                            className="flex items-center px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-100 transition-colors"
                        >
                            <LogOut size={18} className="mr-2" />
                            Se déconnecter
                        </button>
                    </div>
                    <p className="mt-6 text-xs text-gray-400">ID Compte: {firebaseContext.userId}</p>
                </div>
            </div>
        );
    }

    // 4. Show Loading Screen while data is fetching
    if (!isDataLoaded) {
        return (
             <div className="min-h-screen flex items-center justify-center bg-gray-100">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-blue-600 mx-auto mb-4"></div>
                    <h2 className="text-xl font-semibold text-gray-700">Chargement des données...</h2>
                </div>
            </div>
        );
    }

    // 5. Main App Layout
    return (
        <div className="flex h-screen bg-gray-100 overflow-hidden font-sans">
            <MainMenu 
                view={view} 
                setView={setView} 
                userId={firebaseContext.auth.currentUser?.email || firebaseContext.userId}
                isSidebarOpen={isSidebarOpen}
                setIsSidebarOpen={setIsSidebarOpen}
                handleSignOut={handleSignOut}
            />
            
            <main className="flex-1 overflow-y-auto transition-all duration-300">
                <div className="container mx-auto px-6 py-8 mb-20">
                    {view === 'dashboard' && <Dashboard products={products} customers={customers} documents={documents} setView={setView} />}
                    {view === 'stock' && <StockManagement products={products} firebaseContext={firebaseContext} openModal={openModal} openConfirmModal={openConfirmModal} />}
                    {view === 'customers' && <CustomerManagement customers={customers} firebaseContext={firebaseContext} openModal={openModal} openConfirmModal={openConfirmModal} />}
                    {view === 'pos' && <POS products={products} customers={customers} firebaseContext={firebaseContext} settings={settings} openModal={openModal} openConfirmModal={openConfirmModal} onDocumentCreated={() => setView('documents')} />}
                    {view === 'documents' && <DocumentList documents={documents} settings={settings} firebaseContext={firebaseContext} openModal={openModal} openConfirmModal={openConfirmModal} onDocumentCreated={() => {}} products={products} />}
                    {view === 'reports' && <AnnualReport documents={documents} products={products} settings={settings} />}
                    {view === 'settings' && <SettingsComponent settings={settings} firebaseContext={firebaseContext} openModal={openModal} openConfirmModal={openConfirmModal} />}
                </div>
            </main>

            <Modal isOpen={modal.isOpen} onClose={() => setModal(prev => ({ ...prev, isOpen: false }))} title={modal.title} size={modal.size}>
                {modal.content}
            </Modal>

            <ConfirmationModal isOpen={confirmModal.isOpen} onClose={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))} onConfirm={confirmModal.onConfirm} title={confirmModal.title} message={confirmModal.message} />
        </div>
    );
}
