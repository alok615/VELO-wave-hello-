import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import type { User } from '@/types';

export const useAuth = () => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Get initial session
    const getInitialSession = async () => {
      console.log('=== GETTING INITIAL SESSION ===');
      
      try {
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        
        console.log('Session:', session);
        console.log('Session error:', sessionError);
        
        if (sessionError) {
          console.error('Session error:', sessionError);
          setLoading(false);
          return;
        }
        
        if (session?.user) {
          console.log('User found in session:', session.user.id);
          
          // Fetch user profile from database with error handling
          const { data: profile, error: profileError } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', session.user.id)
            .single();
          
          console.log('Profile fetch result:', profile);
          console.log('Profile fetch error:', profileError);
          
          if (profileError) {
            console.error('Failed to fetch profile:', profileError);
            console.error('Error code:', profileError.code);
            console.error('Error message:', profileError.message);
            
            // If profile doesn't exist or can't be fetched, user needs onboarding
            setUser(null);
          } else if (profile) {
            console.log('Profile loaded successfully:', profile);
            setUser(profile);
          } else {
            console.log('No profile found for user');
            setUser(null);
          }
        } else {
          console.log('No session user found');
          setUser(null);
        }
      } catch (err) {
        console.error('Unexpected error in getInitialSession:', err);
        setUser(null);
      }
      
      setLoading(false);
    };

    getInitialSession();

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        console.log('=== AUTH STATE CHANGE ===');
        console.log('Event:', event);
        console.log('Session:', session);
        
        try {
          if (session?.user) {
            console.log('Fetching profile for user:', session.user.id);
            
            const { data: profile, error: profileError } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', session.user.id)
              .single();
            
            console.log('Profile from auth change:', profile);
            console.log('Profile error from auth change:', profileError);
            
            if (profileError) {
              console.error('Profile fetch failed in auth change:', profileError);
              setUser(null);
            } else if (profile) {
              console.log('Profile set from auth change:', profile);
              setUser(profile);
            } else {
              console.log('No profile in auth change');
              setUser(null);
            }
          } else {
            console.log('No user in auth change, setting user to null');
            setUser(null);
          }
        } catch (err) {
          console.error('Error in auth state change:', err);
          setUser(null);
        }
        
        setLoading(false);
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  const signInWithEmail = async (email: string, password: string) => {
    console.log('=== SIGNING IN ===');
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    console.log('Sign in error:', error);
    return { error };
  };

  const signOut = async () => {
    console.log('=== SIGNING OUT ===');
    const { error } = await supabase.auth.signOut();
    return { error };
  };

  return {
    user,
    loading,
    signInWithEmail,
    signOut,
  };
};
