
import React, { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';
import { User, Session } from '@supabase/supabase-js';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  requiresPasswordChange: boolean;
  isAuthorized: boolean;
  login: (emailOrUser: string, password: string) => Promise<void>;
  updatePassword: (newPassword: string) => Promise<void>;
  logout: () => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [requiresPasswordChange, setRequiresPasswordChange] = useState(false);
  const [isAuthorized, setIsAuthorized] = useState(false);

  useEffect(() => {
    // 1. Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      handleSession(session);
      setLoading(false);
    });

    // 2. Listen for changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      handleSession(session);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleSession = async (session: Session | null) => {
      if (session?.user) {
          setUser(session.user);
          setIsAuthorized(true);

          // Check custom role/logic in public.users table
          try {
              const { data } = await supabase
                  .from('users')
                  .select('*')
                  .eq('email', session.user.email)
                  .maybeSingle();
              
              if (data) {
                  setRequiresPasswordChange(!!data.mustChangePassword);
              }
          } catch (e) {
              console.error("Error fetching user profile", e);
          }
      } else {
          setUser(null);
          setIsAuthorized(false);
          setRequiresPasswordChange(false);
      }
  };

  const login = async (userParam: string, passwordParam: string) => {
    const emailInput = userParam.includes('@') ? userParam.trim().toLowerCase() : `${userParam}@lumina.portfolio`;
    
    const { error } = await supabase.auth.signInWithPassword({
        email: emailInput,
        password: passwordParam
    });

    if (error) throw new Error(error.message);
  };

  const updatePassword = async (newPassword: string) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
    
    // Reset flag in DB
    if (user && user.email) {
        await supabase.from('users').update({ mustChangePassword: false }).eq('email', user.email);
        setRequiresPasswordChange(false);
    }
  };

  const logout = async () => {
    await supabase.auth.signOut();
  };

  const sendResetEmail = async (email: string) => {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      if (error) throw new Error(error.message);
  }

  return (
    <AuthContext.Provider value={{ 
      user, 
      loading, 
      requiresPasswordChange, 
      isAuthorized,
      login, 
      updatePassword, 
      logout,
      sendResetEmail
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
