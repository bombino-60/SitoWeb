
import { supabase } from '../supabaseClient';

export const SqlExportService = {
    generateAndDownloadSql: async () => {
        try {
            // Fetch Data from Supabase
            const { data: photos } = await supabase.from('photos').select('*');
            const { data: users } = await supabase.from('users').select('*');
            const { data: tags } = await supabase.from('tags').select('*');
            const { data: settings } = await supabase.from('settings').select('*');

            let sql = `-- DATABASE EXPORT FROM BOMBACCI.IT (SUPABASE)\n`;
            sql += `-- Generated at: ${new Date().toISOString()}\n\n`;
            sql += `SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\n\n`;

            const esc = (str: any) => {
                if (str === undefined || str === null) return 'NULL';
                return `'${String(str).replace(/'/g, "''")}'`;
            };

            // Users
            if (users && users.length > 0) {
                sql += `INSERT INTO \`users\` (\`id\`, \`email\`, \`username\`, \`role\`) VALUES\n`;
                sql += users.map((u: any) => `(${esc(u.id)}, ${esc(u.email)}, ${esc(u.username)}, ${esc(u.role)})`).join(',\n') + `;\n\n`;
            }

            // Photos
            if (photos && photos.length > 0) {
                sql += `INSERT INTO \`photos\` (\`id\`, \`title\`, \`url\`, \`created_at\`, \`tags\`) VALUES\n`;
                sql += photos.map((p: any) => `(${esc(p.id)}, ${esc(p.title)}, ${esc(p.url)}, ${esc(p.created_at)}, ${esc(JSON.stringify(p.tags))})`).join(',\n') + `;\n\n`;
            }
            
            // Settings
             if (settings && settings.length > 0) {
                sql += `INSERT INTO \`settings\` (\`id\`, \`value\`) VALUES\n`;
                sql += settings.map((s: any) => `(${esc(s.id)}, ${esc(JSON.stringify(s.value))})`).join(',\n') + `;\n\n`;
            }

            const blob = new Blob([sql], { type: 'text/sql' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `backup_supabase_${new Date().toISOString().slice(0, 10)}.sql`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);

            return true;
        } catch (error) {
            console.error("SQL Export failed:", error);
            throw error;
        }
    }
};
