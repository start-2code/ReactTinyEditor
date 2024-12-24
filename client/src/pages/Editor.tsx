import { useState, useRef, useEffect } from 'react';
import { Editor as TinyMCEEditor } from '@tinymce/tinymce-react';
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Eye, Save, Edit2, CheckCircle } from 'lucide-react';
import { useToast } from "@/hooks/use-toast";
import { useMutation } from '@tanstack/react-query';

export function Editor() {
  const [content, setContent] = useState('');
  const [isPreview, setIsPreview] = useState(false);
  const [isEditorReady, setIsEditorReady] = useState(false);
  const editorRef = useRef<any>(null);
  const { toast } = useToast();

  useEffect(() => {
    if (isEditorReady && editorRef.current && !isPreview) {
      editorRef.current.setContent(content);
    }
  }, [isEditorReady, content, isPreview]);

  const saveMutation = useMutation({
    mutationFn: async (content: string) => {
      const response = await fetch('/api/content', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content }),
        credentials: 'include',
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || 'Failed to save content');
      }

      return response.json();
    },
    onSuccess: (data) => {
      console.log('Saved content:', data.content);
      toast({
        title: "Success",
        description: "Content saved successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to save content",
        variant: "destructive",
      });
    },
  });

  const handleSubmitQuiz = () => {
    const previewContainer = document.querySelector('.preview-container');
    if (!previewContainer) return;

    const selects = previewContainer.querySelectorAll('select[data-correct-answer]');
    selects.forEach(select => {
      const correctAnswer = (select as HTMLSelectElement).getAttribute('data-correct-answer');
      const selectedValue = (select as HTMLSelectElement).value;

      if (selectedValue === '') {
        select.classList.remove('border-green-500', 'border-red-500');
        select.classList.add('border-yellow-500');
      } else if (selectedValue === correctAnswer) {
        select.classList.remove('border-yellow-500', 'border-red-500');
        select.classList.add('border-green-500');
      } else {
        select.classList.remove('border-yellow-500', 'border-green-500');
        select.classList.add('border-red-500');
      }
    });
  };

  const handleSave = () => {
    if (!isEditorReady) {
      toast({
        title: "Error",
        description: "Editor is not ready yet",
        variant: "destructive",
      });
      return;
    }

    if (editorRef.current) {
      const currentContent = editorRef.current.getContent();
      console.log('Content being saved:', content);
      saveMutation.mutate(content);
      setContent(content);
    }
  };

  const togglePreview = () => {
    if (!isEditorReady) {
      toast({
        title: "Error",
        description: "Editor is not ready yet",
        variant: "destructive",
      });
      return;
    }

    if (editorRef.current) {
      if (isPreview) {
        editorRef.current.setContent(content);
      } else {
        const currentContent = editorRef.current.getContent();
        setContent(currentContent);
      }
      setIsPreview(!isPreview);
    }
  };

  const transformContent = (htmlContent: string) => {
    let transformedContent = htmlContent.replace(
      /<cloze>(.*?)<\/cloze>/g, 
      (_match, text) => `<input type="text" class="border border-gray-300 rounded px-2 py-1 mx-1" placeholder="${text}" />`
    );

    transformedContent = transformedContent.replace(
      /<dropdown items="(.*?)"(?:\s+randomize="(\d*)")?\s*>(.*?)<\/dropdown>/g,
      (match, itemsStr, randomize, label) => {
        try {
          const decodedItemsStr = itemsStr
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'")
            .replace(/&amp;/g, '&');

          console.log('Attempting to parse items:', decodedItemsStr);
          const items = JSON.parse(decodedItemsStr);

          if (!Array.isArray(items)) {
            console.error('Items is not an array:', items);
            return match;
          }

          const allOptions = [...items];
          if (!allOptions.includes(label)) {
            allOptions.push(label);
          }

          if (randomize) {
            for (let i = allOptions.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              [allOptions[i], allOptions[j]] = [allOptions[j], allOptions[i]];
            }
          }

          const options = allOptions.map((item: string) => 
            `<option value="${item}">${item}</option>`
          ).join('');

          return `<select data-correct-answer="${label}" class="border-2 border-gray-300 rounded px-2 py-1 mx-1 transition-colors duration-200">
            <option value="" disabled selected>Select an option...</option>
            ${options}
          </select>`;
        } catch (error) {
          console.error('Error parsing dropdown items:', error);
          console.log('Original items string:', itemsStr);
          return match;
        }
      }
    );

    return transformedContent;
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
              disabled={!isEditorReady || saveMutation.isPending}
            >
              {isPreview ? <Edit2 className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              {isPreview ? 'Edit' : 'Preview'}
            </Button>
            <Button
              onClick={handleSave}
              className="flex items-center gap-2"
              disabled={!isEditorReady || saveMutation.isPending}
            >
              <Save className="w-4 h-4" />
              Save
            </Button>
          </div>
        </div>

        {isPreview ? (
          <div className="space-y-4">
            <div 
              className="preview-container prose max-w-none"
              dangerouslySetInnerHTML={{ __html: transformContent(content) }} 
            />
            <div className="flex justify-end mt-4">
              <Button
                onClick={handleSubmitQuiz}
                className="flex items-center gap-2"
              >
                <CheckCircle className="w-4 h-4" />
                Submit Answers
              </Button>
            </div>
          </div>
        ) : (
          <TinyMCEEditor
            onInit={(evt, editor) => {
              editorRef.current = editor;
              setIsEditorReady(true);
            }}
            initialValue={content}
            init={{
              base_url: '/tinymce',
              height: 500,
              plugins: "link lists image media table makegap makedropdown wordlistblock makeworddrop code fullscreen searchreplace accordion pagebreak codesample ",
              toolbar1: "undo redo | bold italic underline forecolor | fontsize | bullist numlist | link image media | table ",
              toolbar2: "wordlistblock makeworddrop makegap fullscreen code searchreplace accordion pagebreak codesample makedropdown",
              content_css: "/tinymce/css/tinymce.css",
              extended_valid_elements: "cloze[alternatives],dropdown[items|randomize],worddrop[list]",
              menubar: false,
              content_style: 'body { font-family:Helvetica,Arial,sans-serif; font-size:14px }',
              skin: "oxide",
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