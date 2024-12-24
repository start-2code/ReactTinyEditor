import { useState, useRef } from 'react';
import { Editor as TinyMCEEditor } from '@tinymce/tinymce-react';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Eye, Save, Edit2 } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import { useMutation } from '@tanstack/react-query';

export function Editor() {
  const [content, setContent] = useState('');
  const [isPreview, setIsPreview] = useState(false);
  const editorRef = useRef<any>(null);
  const { toast } = useToast();

  const saveMutation = useMutation({
    mutationFn: async (content: string) => {
      const response = await fetch('/api/content', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content }),
      });

      if (!response.ok) {
        throw new Error('Failed to save content');
      }

      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Success",
        description: "Content saved successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to save content",
        variant: "destructive",
      });
    },
  });

  const handleSave = () => {
    if (editorRef.current) {
      const content = editorRef.current.getContent();
      saveMutation.mutate(content);
    }
  };

  const togglePreview = () => {
    if (editorRef.current) {
      const content = editorRef.current.getContent();
      setContent(content);
      setIsPreview(!isPreview);
    }
  };

  return (
    <div className="container mx-auto p-4 max-w-5xl">
      <Card className="p-6">
        <div className="flex justify-between items-center mb-4">
          <h1 className="text-2xl font-bold">Rich Text Editor</h1>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={togglePreview}
              className="flex items-center gap-2"
            >
              {isPreview ? <Edit2 className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              {isPreview ? 'Edit' : 'Preview'}
            </Button>
            <Button
              onClick={handleSave}
              className="flex items-center gap-2"
              disabled={saveMutation.isPending}
            >
              <Save className="w-4 h-4" />
              Save
            </Button>
          </div>
        </div>

        {isPreview ? (
          <div 
            className="prose max-w-none"
            dangerouslySetInnerHTML={{ __html: content }} 
          />
        ) : (
          <TinyMCEEditor
            onInit={(evt, editor) => editorRef.current = editor}
            init={{
              base_url: '/tinymce', // Point to local TinyMCE installation
              height: 500,
              menubar: true,
              plugins: [
                'advlist', 'autolink', 'lists', 'link', 'image', 'charmap',
                'anchor', 'searchreplace', 'visualblocks', 'code', 'fullscreen',
                'insertdatetime', 'media', 'table', 'preview', 'help', 'wordcount',
                'wordlistblock', 'makegap', 'makeworddrop', 'codesample'
              ],
              toolbar: 'undo redo | blocks | ' +
                'bold italic forecolor | alignleft aligncenter ' +
                'alignright alignjustify | bullist numlist outdent indent | ' +
                'removeformat | wordlistblock makegap makeworddrop | code codesample | help',
              content_style: 'body { font-family:Helvetica,Arial,sans-serif; font-size:14px }',
              skin: "oxide",
              content_css: "default",
              promotion: false,
              codesample_languages: [
                { text: 'HTML/XML', value: 'markup' },
                { text: 'JavaScript', value: 'javascript' },
                { text: 'CSS', value: 'css' },
                { text: 'PHP', value: 'php' },
                { text: 'Ruby', value: 'ruby' },
                { text: 'Python', value: 'python' },
                { text: 'Java', value: 'java' },
                { text: 'C', value: 'c' },
                { text: 'C#', value: 'csharp' },
                { text: 'C++', value: 'cpp' }
              ],
            }}
          />
        )}
      </Card>
    </div>
  );
}