"use client"
import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#0a0a16] px-6 text-center text-white overflow-hidden relative">
      <div className="relative z-10 max-w-lg">
        <div className="text-8xl mb-8 animate-bounce unique-float">
          🧑‍🚀
        </div>
        <h1 className="text-9xl font-black tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-purple-400 via-pink-500 to-red-500 drop-shadow-[0_5px_5px_rgba(0,0,0,0.8)]">
          404
        </h1>
        <h2 className="mt-4 text-2xl font-bold md:text-3xl">
          Houston, temos um problema...
        </h2>
        
        <p className="mt-4 text-gray-400 text-base md:text-lg">
          Parece que você pegou a rota errada na galáxia e acabou em um buraco negro. 
          A página que você procura não existe (ou foi engolida por um alienígena).
        </p>
        <div className="mt-8">
          <Link
            href="/"
            className="inline-block rounded-full bg-gradient-to-r from-indigo-500 to-purple-600 px-8 py-4 text-sm font-semibold shadow-lg shadow-indigo-500/30 hover:from-indigo-600 hover:to-purple-700 hover:shadow-indigo-500/50 transition-all duration-300 transform hover:-translate-y-1 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 focus:ring-offset-[#0a0a16]"
          >
            🚀 Teletransportar para a Home
          </Link>
        </div>
      </div>
      <style jsx global>{`
        @keyframes float {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(-20px) rotate(5deg); }
        }
        .unique-float {
          animation: float 4s ease-in-out infinite;
        }
      `}</style>
    </main>
  )
}
